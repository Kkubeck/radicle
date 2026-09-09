#!/usr/bin/env python3
"""Generate climate-record.js from data/probe-telemetry.csv.

The dormancy engine is synchronous and is loaded both by the page and by the
simulation worker via importScripts, so the climate record cannot be fetched at
runtime. It is baked into a JS module instead. Re-run this whenever the
telemetry CSV changes:

    python3 scripts/build-climate-record.py

Series taken from the ARGUS record:
    warm_bench <- lab_temp       biodome <- dome_temp      outside <- surface_temp
    humidity   <- dome_humidity  light   <- surface_light
The walk-in cooler is NOT in this record: ARGUS `cold_store` is a building room
running 8-15C, so the engine keeps its own synthetic ~4C profile for the fridge.
"""
import csv
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'probe-telemetry.csv')
OUT = os.path.join(ROOT, 'climate-record.js')

SERIES = {
    'warm_bench': ('lab_temp_mean', 'lab_temp_min', 'lab_temp_max'),
    'biodome':    ('dome_temp_mean', 'dome_temp_min', 'dome_temp_max'),
    'outside':    ('surface_temp_mean', 'surface_temp_min', 'surface_temp_max'),
}


def interpolate(values, label):
    """Fill interior gaps linearly and report them.

    The ARGUS record has one 7-day outage (2024-07-10 to 16) on the surface
    probe, light, cold store and dome humidity. Endpoints exist either side and
    mid-July is seasonally flat, so straight-line fill is defensible. Imputed
    indices are reported so the module can declare them rather than pass them
    off as observations.
    """
    idx_missing = [i for i, v in enumerate(values) if v is None]
    if not idx_missing:
        return values, []

    known = [i for i, v in enumerate(values) if v is not None]
    if not known:
        sys.exit(f'{label}: no observations at all')
    lo, hi = known[0], known[-1]
    for i in idx_missing:
        if i < lo:
            values[i] = values[lo]
        elif i > hi:
            values[i] = values[hi]
        else:
            prev = max(k for k in known if k < i)
            nxt = min(k for k in known if k > i)
            span = nxt - prev
            values[i] = values[prev] + (values[nxt] - values[prev]) * (i - prev) / span
    return values, idx_missing


def column(rows, name):
    return [float(r[name]) if r[name].strip() != '' else None for r in rows]


def fmt(values):
    """One decimal place, no trailing '.0', wrapped for readability."""
    out, line = [], []
    for v in values:
        s = f'{v:.1f}'.rstrip('0').rstrip('.')
        line.append(s if s else '0')
        if len(line) == 20:
            out.append(','.join(line))
            line = []
    if line:
        out.append(','.join(line))
    return ',\n    '.join(out)


def main():
    with open(SRC, newline='') as fh:
        rows = list(csv.DictReader(fh))
    if not rows:
        sys.exit('no rows in ' + SRC)

    n = len(rows)
    first, last = rows[0]['date'], rows[-1]['date']

    imputed = set()
    cols = {}
    for comp, (mean_c, min_c, max_c) in SERIES.items():
        cols[comp] = {}
        for stat, src in (('mean', mean_c), ('min', min_c), ('max', max_c)):
            vals, gaps = interpolate(column(rows, src), src)
            cols[comp][stat] = vals
            imputed.update(gaps)
    # Calendar position of each observation, year stripped. The engine reads the
    # date FROM the record, so the month shown always matches the weather being
    # replayed no matter where a game starts in the loop.
    months = [int(r['date'][5:7]) - 1 for r in rows]
    daysofmonth = [int(r['date'][8:10]) for r in rows]

    humidity, g = interpolate(column(rows, 'dome_humidity_mean'), 'dome_humidity_mean')
    imputed.update(g)
    light, g = interpolate(column(rows, 'surface_light_mean'), 'surface_light_mean')
    imputed.update(g)
    imputed = sorted(imputed)
    if imputed:
        print(f'imputed {len(imputed)} day(s) by linear fill: '
              f'{rows[imputed[0]]["date"]} .. {rows[imputed[-1]]["date"]}')

    parts = [
        '// GENERATED FILE -- do not edit by hand.',
        '// Built from data/probe-telemetry.csv by scripts/build-climate-record.py',
        f'// {n} consecutive daily observations, {first} to {last}.',
        '//',
        '// The year is deliberately stripped. The engine treats this as one',
        '// continuous loop and each game picks its own start index, so a run that',
        '// opens in deep winter is a different problem from one that opens in spring.',
        '(function (root) {',
        "  'use strict';",
        '  root.ClimateRecord = {',
        f'    days: {n},',
        f'    source: {{ from: {first!r}, to: {last!r} }},'.replace("'", '"'),
        '    // Indices filled by linear interpolation across a sensor outage,',
        '    // not observations. Declared so they can be excluded from any',
        '    // analysis that should only use measured data.',
        f'    imputed: {imputed!r},'.replace("'", '"'),
        '    series: {',
    ]
    for comp in SERIES:
        parts.append(f'      {comp}: {{')
        for stat in ('mean', 'min', 'max'):
            parts.append(f'        {stat}: [\n    {fmt(cols[comp][stat])}\n        ],')
        parts.append('      },')
    parts.append(f'    }},')
    def fmt_int(values):
        out, line = [], []
        for v in values:
            line.append(str(v))
            if len(line) == 40:
                out.append(','.join(line)); line = []
        if line: out.append(','.join(line))
        return ',\n    '.join(out)

    parts.append(f'    month: [\n    {fmt_int(months)}\n    ],')
    parts.append(f'    dayOfMonth: [\n    {fmt_int(daysofmonth)}\n    ],')
    parts.append(f'    humidity: [\n    {fmt(humidity)}\n    ],')
    parts.append(f'    light: [\n    {fmt(light)}\n    ]')
    parts.append('  };')
    parts.append("})(typeof self !== 'undefined' ? self : this);")

    with open(OUT, 'w') as fh:
        fh.write('\n'.join(parts) + '\n')

    size = os.path.getsize(OUT)
    print(f'wrote {OUT} -- {n} days ({first} to {last}), {size/1024:.1f} KB')


if __name__ == '__main__':
    main()

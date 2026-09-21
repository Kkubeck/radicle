#!/usr/bin/env python3
"""What did UBCBG's own propagation cards actually do, and how long did it take?

Radicle's dormancy model comes from the literature (docs/dormancy-lit-review.md,
data/taxa-dormancy-verification.csv). This script asks a different question,
Kevin Kubeck's, 2026-09-21:

    "Would be interesting to look at our historical propagation data to see if
    we ever 'broke the mold'. For us humans caught in the now it's hard to see
    changes over time. I may have always treated seed one way, but the trick
    with MD is that it shouldn't germinate no matter what until it has finished
    maturing."

So there are three possible answers per taxon, and the third is the common one:

    1. The record agrees with the literature.
    2. The record disagrees: seed germinated under a treatment the assigned
       dormancy class says should not work. That is breaking the mould.
    3. NOBODY EVER TESTED. Every recorded sowing used the same treatment,
       because that is what the taxon "needs". Habit, not biology, and the
       record cannot tell the two apart. This is reported explicitly rather
       than left as a gap.

Source: cards.db, the OCR'd propagation card corpus (12,764 cards, complete;
see the prop card reader project). `extractions.propagation_text` holds the
card's free text, which is where sowing dates, treatments and germination notes
live. Typical shapes, all real:

    "SOWN NOV 8 1987 COLDFRAME | - Germe. Feb 29/88 - only 1 seedling"
    "PD fridge 90d NOV 09 2022 sown | G. Feb 15, 2023 (1) feeding"
    "s CS 28d in fridge, GH not on bottom heat | FEB 06 2018 Sown | G. April 1, 2018"

Data definitions
----------------
A CardRecord is
    (card_id, taxon, genus, sow, germ, days, treatment, cold_days, warm_days)
  card_id    Integer   extractions.card_id, so any row can be read back to the card
  taxon      String    botanical_name as OCR'd, lightly normalised
  genus      String    first word of taxon
  sow, germ  String    "YYYY-MM-DD"
  days       Natural   germ - sow, in days
  treatment  String    one of TREATMENTS, read from the text before the sowing
  cold_days  Natural   stratification duration if the card states one, else 0
  warm_days  Natural   warm stratification duration if stated, else 0

Limits, stated once:

  * This is OCR of handwriting. A card that cannot be parsed is dropped, never
    guessed at. The run prints how many were dropped and why.
  * A germination note is the first one on the card. Cards recording several
    flushes collapse to the earliest.
  * "No treatment recorded" is not "no treatment given". It means the card does
    not say, which is why the never-tested finding counts treatments actually
    written down and says so.
  * Two-digit years are read as 19xx above 26 and 20xx at or below, which is
    right for a corpus that starts in the 1950s and ends this year.

Run from the project root:
    python3 scripts/card-germination.py

Outputs:
    data/card-germination.csv     one row per parsed sowing
    data/card-germination-summary.csv   per taxon: treatments tried, intervals
"""

import csv
import os
import re
import sqlite3
import statistics
import sys
from collections import Counter, defaultdict
from datetime import date

CARDS_DB = "/home/hevek/Desktop/inventory/cards.db"
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir, "data")

# Treatment classes, most specific first: a card saying "warm strat then CS 90d"
# is warm+cold, not cold.
TREATMENTS = ["ga3", "warm+cold", "cold", "coldframe", "scarify", "soak", "none recorded"]

MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun",
     "jul", "aug", "sep", "oct", "nov", "dec"])}

DATE_RX = re.compile(
    r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*"
    r"(\d{1,2})\s*(?:,|/|-|\s)\s*(\d{2,4})\b", re.I)

# Numeric day-month-year, as in "G. 20-6-83". Day first: these are British-style
# cards, and a month-first reading would turn 20-6-83 into an impossible month.
NUM_DATE_RX = re.compile(r"\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b")

SOW_RX = re.compile(r"\bsow(?:n|ing|ed)?\b", re.I)
GERM_RX = re.compile(r"\bG\.\s|\bgerm\w*", re.I)
# "FAILED TO GERMINATE", "no germination", "needs light to germinate": the word
# appears but nothing germinated, or the line is advice rather than a record.
NOT_GERM_RX = re.compile(
    r"fail\w*\s+to\s+germ|did\s+not\s+germ|no\s+germ|never\s+germ|"
    r"to\s+germinate|poor\s+germ|germination\s+test", re.I)

# Duration phrases: "CS 28d", "90 d", "cold strat 120 days", "PD fridge 90d"
COLD_DAYS_RX = re.compile(
    r"(?:cs|cold\s*strat\w*|strat\w*|fridge|cooler|pd)\D{0,14}?(\d{1,3})\s*(?:d\b|days?)",
    re.I)
WARM_DAYS_RX = re.compile(r"(?:ws|warm\s*strat\w*)\D{0,14}?(\d{1,3})\s*(?:d\b|days?)", re.I)

MAX_INTERVAL_DAYS = 1500   # ~4 years; longer is a second sowing or an OCR slip
THIS_YEAR = date.today().year


def parse_date(match):
    """Match -> String or None. "Feb 29/88" and "NOV 8 1987" to "YYYY-MM-DD"."""
    mon = MONTHS[match.group(1)[:3].lower()]
    day = int(match.group(2))
    year = int(match.group(3))
    if year < 100:
        year += 2000 if year <= (THIS_YEAR % 100) else 1900
    if not (1900 <= year <= THIS_YEAR):
        return None
    try:                      # OCR produces "Feb 30" and "Apr 31"
        date(year, mon, day)
    except ValueError:
        return None
    return "%04d-%02d-%02d" % (year, mon, day)


def days_between(a, b):
    """String String -> Integer. Calendar days from a to b."""
    ya, ma, da = (int(x) for x in a.split("-"))
    yb, mb, db = (int(x) for x in b.split("-"))
    return (date(yb, mb, db) - date(ya, ma, da)).days


def segments(text):
    """String -> list of String. The card's lines.

    Card text arrives as lines joined by newlines or "|". Each line is a
    separate note, so a date belongs to the keyword on its own line. Matching
    a keyword to "the nearest date anywhere in the text" does not work: where a
    card carries one date, sowing and germination both resolve to it and every
    interval collapses to zero.
    """
    return [p.strip() for p in re.split(r"[\n|]+", text) if p.strip()]


def first_date(segment, start=0):
    """String Natural -> String or None.

    The first parseable date at or after `start`. The offset matters because
    many cards put both events on one line: "SOWN-POLY SHADEHOUSE OCT 04 2005
    G. Nov 01, 2006". Searching the whole line would return the sowing date
    twice and the interval would vanish.
    """
    best = None
    for m in DATE_RX.finditer(segment):
        if m.start() < start:
            continue
        iso = parse_date(m)
        if iso:
            best = (m.start(), iso)
            break
    for m in NUM_DATE_RX.finditer(segment):
        if m.start() < start or (best and m.start() > best[0]):
            continue
        iso = parse_numeric_date(m)
        if iso:
            best = (m.start(), iso)
            break
    return best[1] if best else None


def parse_numeric_date(match):
    """Match -> String or None. "20-6-83" read day-month-year."""
    day, mon, year = (int(g) for g in match.groups())
    if year < 100:
        year += 2000 if year <= (THIS_YEAR % 100) else 1900
    if not (1 <= mon <= 12) or not (1900 <= year <= THIS_YEAR):
        return None
    try:
        date(year, mon, day)
    except ValueError:
        return None
    return "%04d-%02d-%02d" % (year, mon, day)


def classify_treatment(text):
    """String -> String. Which treatment class the card describes."""
    t = text.lower()
    if re.search(r"ga-?3|gibberell", t):
        return "ga3"
    cold = re.search(r"\bcs\b|cold\s*strat|stratif|fridge|cooler|\bpd\b", t)
    warm = re.search(r"warm\s*strat|\bws\b", t)
    if cold and warm:
        return "warm+cold"
    if cold:
        return "cold"
    if re.search(r"cold\s*frame", t):
        return "coldframe"
    if re.search(r"scarif|chip|nick|sandpaper|boil|hot water|acid", t):
        return "scarify"
    if re.search(r"soak", t):
        return "soak"
    return "none recorded"


def duration(rx, text):
    """Regex String -> Natural. The stated treatment length, or 0."""
    m = rx.search(text)
    if not m:
        return 0
    n = int(m.group(1))
    return n if 1 <= n <= 400 else 0


def parse_card(card_id, taxon, text):
    """Integer String String -> (CardRecord, None) or (None, reason)."""
    segs = segments(text)
    sow_i, sow = None, None
    for i, seg in enumerate(segs):
        if SOW_RX.search(seg):
            d = first_date(seg)
            if d:
                sow_i, sow = i, d
                break
    if sow is None:
        return None, ("no sowing mentioned" if not SOW_RX.search(text)
                      else "sowing date not parseable")
    germ = None
    for seg in segs[sow_i:]:
        m = GERM_RX.search(seg)
        if not m or NOT_GERM_RX.search(seg):
            continue
        d = first_date(seg, m.end())
        if d is None:
            d = first_date(seg)
        if d and d != sow:
            germ = d
            break
    if germ is None:
        return None, ("no germination mentioned" if not GERM_RX.search(text)
                      else "germination date not parseable")
    days = days_between(sow, germ)
    if days < 0:
        return None, "germination before sowing"
    if days > MAX_INTERVAL_DAYS:
        return None, "interval over %d days" % MAX_INTERVAL_DAYS
    before = " ".join(segs[:sow_i + 1])
    return {
        "card_id": card_id,
        "taxon": taxon,
        "genus": taxon.split()[0] if taxon else "",
        "sow": sow,
        "germ": germ,
        "days": days,
        "treatment": classify_treatment(before),
        "cold_days": duration(COLD_DAYS_RX, text),
        "warm_days": duration(WARM_DAYS_RX, text),
    }, None


def clean_taxon(raw):
    """String -> String. Drop authorities and OCR noise from a name."""
    s = re.sub(r"\s+", " ", (raw or "").strip())
    s = re.sub(r"\(.*?\)", "", s)
    words = [w for w in s.split() if w]
    keep = []
    for w in words[:3]:
        if w[:1].isupper() and keep:      # an authority, e.g. "Rehd."
            break
        keep.append(w)
    return " ".join(keep[:2])


def load_records():
    """-> (list of CardRecord, Counter of drop reasons)."""
    if not os.path.exists(CARDS_DB):
        raise SystemExit("cards.db not found at %s" % CARDS_DB)
    con = sqlite3.connect(CARDS_DB)
    rows = con.execute(
        "select card_id, botanical_name, propagation_text from extractions "
        "where propagation_text is not null and length(propagation_text) > 10"
    ).fetchall()
    out, dropped = [], Counter()
    for card_id, name, text in rows:
        taxon = clean_taxon(name)
        if not taxon:
            dropped["no taxon on card"] += 1
            continue
        rec, why = parse_card(card_id, taxon, text)
        if rec is None:
            dropped[why] += 1
        else:
            out.append(rec)
    return out, dropped


def summarise(records, key="taxon", min_records=3):
    """list String Natural -> dict of key -> row.

    A taxon is "never tested" when every parsed sowing of it used one
    treatment class. That is a statement about the record, not the plant.
    """
    by_taxon = defaultdict(list)
    for r in records:
        by_taxon[r[key]].append(r)
    rows = {}
    for taxon, rs in by_taxon.items():
        if len(rs) < min_records:
            continue
        treatments = Counter(r["treatment"] for r in rs)
        days = sorted(r["days"] for r in rs)
        tried = [t for t in treatments if t != "none recorded"]
        rows[taxon] = {
            key: taxon,
            "sowings": len(rs),
            "first_sowing": min(r["sow"] for r in rs),
            "last_sowing": max(r["sow"] for r in rs),
            "median_days": int(statistics.median(days)),
            "min_days": days[0],
            "max_days": days[-1],
            "treatments_recorded": len(tried),
            "never_tested_otherwise": "TRUE" if len(tried) <= 1 else "FALSE",
            "treatment_mix": ";".join("%s=%d" % (t, n)
                                      for t, n in treatments.most_common()),
        }
    return rows


def write_csv(path, rows, fields):
    """String iterable list -> None."""
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        for row in rows:
            w.writerow(row)


def main():
    records, dropped = load_records()
    records.sort(key=lambda r: (r["taxon"], r["sow"]))
    write_csv(os.path.join(OUT_DIR, "card-germination.csv"), records,
              ["card_id", "taxon", "genus", "sow", "germ", "days",
               "treatment", "cold_days", "warm_days"])

    fields = ["sowings", "first_sowing", "last_sowing", "median_days",
              "min_days", "max_days", "treatments_recorded",
              "never_tested_otherwise", "treatment_mix"]
    summary = summarise(records, "taxon", 3)
    write_csv(os.path.join(OUT_DIR, "card-germination-summary.csv"),
              [summary[t] for t in sorted(summary)], ["taxon"] + fields)
    by_genus = summarise(records, "genus", 5)
    write_csv(os.path.join(OUT_DIR, "card-germination-by-genus.csv"),
              [by_genus[g] for g in sorted(by_genus)], ["genus"] + fields)

    print("Parsed %d sowings with a germination date, %d taxa with 3 or more."
          % (len(records), len(summary)))
    print("Dropped:")
    for why, n in dropped.most_common():
        print("  %-28s %d" % (why, n))
    print()
    print("Interval to germination by treatment, all taxa:")
    by_t = defaultdict(list)
    for r in records:
        by_t[r["treatment"]].append(r["days"])
    for t in TREATMENTS:
        v = by_t.get(t)
        if v:
            v.sort()
            print("  %-14s n=%-5d median %4d d   quartiles %d / %d"
                  % (t, len(v), statistics.median(v),
                     v[len(v) // 4], v[3 * len(v) // 4]))
    for label, table in (("Taxa", summary), ("Genera", by_genus)):
        never = [t for t, r in table.items() if r["never_tested_otherwise"] == "TRUE"]
        print()
        print("%s whose cards record only one treatment class: %d of %d (%.0f%%)."
              % (label, len(never), len(table),
                 100 * len(never) / len(table) if table else 0))

    # The genera Radicle teaches, which is why this script exists.
    taxa_csv = os.path.join(OUT_DIR, "taxa.csv")
    if os.path.exists(taxa_csv):
        with open(taxa_csv, newline="", encoding="utf-8") as fh:
            want = {r["genus"]: r["dormancy_class"] for r in csv.DictReader(fh)}
        print()
        print("Radicle genera in the card record:")
        print("  %-14s %-6s %5s  %-9s %s"
              % ("genus", "class", "sown", "median", "treatments recorded"))
        for g in sorted(want):
            r = by_genus.get(g)
            if r:
                print("  %-14s %-6s %5d  %4d d    %s"
                      % (g, want[g], r["sowings"], r["median_days"],
                         r["treatment_mix"]))


if __name__ == "__main__":
    main()

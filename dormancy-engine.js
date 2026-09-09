// Radicle Dormancy Engine
// Pure seed-dormancy and environment model. No DOM, no localStorage, no game state.
//
// Loaded by both consumers so the biology exists in exactly one place:
//   - main thread : <script src="dormancy-engine.js"> before game-state.js
//   - sim worker  : importScripts(<absolute url>) prepended to the worker blob
//
// `self` is defined in Window and in WorkerGlobalScope; the `this` fallback is
// for node, where the test suite shims global.self.
(function(root) {
  'use strict';

  var DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var SEASONS = ['Winter','Winter','Spring','Spring','Spring','Summer',
                 'Summer','Summer','Autumn','Autumn','Autumn','Winter'];

  // --- Dormancy class configs ---
  var DORMANCY = {
    PD: {
      label: 'Physiological Dormancy',
      germ_prob: 0.08,
      germ_min_temp: 3,
      exam_external: 'Coat soft, smooth, uniformly coloured. Surface yields slightly under fingernail pressure. Hilum clearly visible. Seed weight moderate for size.',
      exam_water: 'Seeds sink and begin to swell within a few hours. Surface becomes slightly tacky. Seed weight noticeably increases after 24h soak.',
      exam_cross: 'Embryo fully formed. Cotyledons fill the seed cavity completely. Internal tissue appears intact and well-differentiated. Endosperm minimal or absent.'
    },
    MD: {
      label: 'Morphological Dormancy',
      germ_prob: 0.10,
      germ_min_temp: 10,
      exam_external: 'Coat papery, thin. Seed feels unusually light for its size. Surface dull, matte finish. Hilum visible.',
      exam_water: 'Seeds absorb water steadily over 24h. Noticeable swelling. No unusual surface changes observed.',
      exam_cross: 'Embryo small and poorly differentiated. Cotyledons rudimentary, not filling seed cavity. Large endosperm mass surrounds the embryo.'
    },
    MPD: {
      label: 'Morphophysiological Dormancy',
      germ_prob: 0.05,
      germ_min_temp: 10,
      exam_external: 'Coat soft, papery texture. Seed feels relatively light for its size. Surface lacks any glossy sheen. No surface cracking or damage visible.',
      exam_water: 'Seeds take up water gradually. Mild swelling observed after 24h. No dramatic surface changes.',
      exam_cross: 'Embryo small, undifferentiated. Cotyledons rudimentary, not filling seed cavity. Substantial endosperm surrounds the embryo.'
    },
    PY: {
      label: 'Physical Dormancy',
      germ_prob: 0.12,
      germ_min_temp: 10,
      exam_external: 'Coat very hard, smooth, glossy. Resists fingernail pressure firmly. Uniform surface with no obvious entry points. Hilum may be recessed.',
      exam_water: 'Seeds remain at surface, floating. No visible swelling after 24h. Surface appearance and weight unchanged.',
      exam_cross: 'Embryo well-formed. Cotyledons fill the seed cavity. Internal tissues appear mature and intact. Endosperm minimal or absent.'
    },
    PY_PD: {
      label: 'Combinational Dormancy (PY+PD)',
      germ_prob: 0.08,
      germ_min_temp: 10,
      exam_external: 'Coat hard, smooth, glossy. Resists scratching and fingernail pressure. Solid weight for its size. Hilum recessed or plugged.',
      exam_water: 'Seeds remain at surface with no swelling after 24h. Coat and surface appearance unchanged.',
      exam_cross: 'Embryo fully formed. Cotyledons well-developed, filling the seed cavity. Internal tissues appear mature. Endosperm minimal.'
    }
  };

  // --- Climate ----------------------------------------------------------
  // The environment is the real ARGUS record replayed day for day, not a
  // sampled climatology. climate-record.js supplies 1096 consecutive daily
  // observations with the year stripped; the engine treats them as one loop.
  //
  // Each game picks a start index into that loop from its weather_seed, so a
  // run opening in deep winter is a genuinely different problem from one
  // opening in spring, and two players sharing a seed share the weather
  // exactly. That is what makes a class comparable.
  var RECORD = (typeof self !== 'undefined' ? self : this).ClimateRecord;
  if (!RECORD) throw new Error('dormancy-engine.js requires climate-record.js to be loaded first');

  var RECORD_DAYS = RECORD.days;
  var MISSION_DAYS = 1095;            // three years: rescue arrives on the last day
  var MOISTURE_DECAY = { fridge: 2, warm_bench: 4, biodome: 5, outside: 7 };
  var COMPARTMENTS = ['fridge', 'warm_bench', 'biodome', 'outside'];

  // Pot slots per compartment. Scarcity is deliberately uneven: the walk-in
  // cooler is the bottleneck in a real nursery, and everything that needs cold
  // stratification competes for it. Ground outside is comparatively cheap, but
  // exposed. Shared here so the simulator can enforce the same ceilings.
  var BENCH_CAPACITY = { fridge: 6, warm_bench: 10, biodome: 12, outside: 20 };

  // Lots that may be held from the seed store at once. Returning a lot frees a
  // place; the store keeps what was not used.
  var MAX_CONCURRENT_LOTS = 8;

  // The walk-in cooler is not in the ARGUS record: its `cold_store` series is a
  // building room running 8-15C. The game's fridge stays a modelled ~4C.
  var FRIDGE = { mean: 4.0, min: 3.0, max: 5.0, humidity: 92, light: 0 };

  // --- Seeded PRNG (sin-hash, deterministic per seed) ---
  function weatherRand(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Where a game day falls in the record. Games run past the record length and
  // simply wrap, so a three-year mission sees the full three years once.
  function recordIndex(day, weatherSeed) {
    var offset = Math.abs(Math.floor(weatherSeed || 0)) % RECORD_DAYS;
    var d = Math.max(1, Math.floor(day)) - 1;
    return (offset + d) % RECORD_DAYS;
  }

  // Calendar position of a game day, read FROM the record rather than counted
  // from day 1. A game starting at record index 167 opens in June and the
  // calendar says June: the displayed month always matches the weather being
  // replayed. Deriving it from the raw day instead would show a month that had
  // nothing to do with the season, which would make "sow in autumn" a lie.
  //
  // The ship keeps Earth reckoning and the dome runs an Earth-normative
  // programme, which is also why this record is the right data. Seasons stay
  // legible so the timing knowledge transfers to a real nursery.
  function dayToCalendar(day, weatherSeed) {
    var d = Math.max(1, Math.floor(day));
    var i = recordIndex(d, weatherSeed);
    var m = RECORD.month[i];
    return {
      missionDay: d,
      year: Math.floor((d - 1) / 365) + 1,   // elapsed mission year, not a date
      month: m,
      dayOfMonth: RECORD.dayOfMonth[i],
      monthName: MONTH_NAMES[m],
      season: SEASONS[m],
      recordIndex: i
    };
  }

  function dayToMonth(day, weatherSeed) {
    return dayToCalendar(day, weatherSeed).month;
  }

  // Utah chill unit model, simplified to daily granularity.
  // Above 16C chill is actively removed.
  function computeChillUnits(temp) {
    if (temp < 0)   return 0;
    if (temp < 1.5) return 0.5;
    if (temp <= 7)  return 1.0;
    if (temp <= 13) return 0.5;
    if (temp <= 16) return 0;
    return -0.5;
  }

  function getMoistureDecay(compartment) {
    return MOISTURE_DECAY[compartment] || 4;
  }

  // Observed conditions for a compartment on a given game day.
  // Returns the recorded daily mean plus that day's real min and max.
  function getEnvironment(compartment, day, weatherSeed) {
    if (compartment === 'fridge') {
      // Small deterministic drift so the cooler is not perfectly flat.
      var j = (weatherRand((weatherSeed || 0) + Math.floor(day) * 997) - 0.5) * 0.6;
      return {
        temp: +(FRIDGE.mean + j).toFixed(1),
        min: FRIDGE.min, max: FRIDGE.max,
        humidity: FRIDGE.humidity, light: FRIDGE.light,
        imputed: false
      };
    }
    var series = RECORD.series[compartment] || RECORD.series.warm_bench;
    var i = recordIndex(day, weatherSeed);
    var humidity = (compartment === 'warm_bench') ? 60 : RECORD.humidity[i];
    var light;
    if (compartment === 'warm_bench') light = 80;
    else if (compartment === 'biodome') light = +(RECORD.light[i] * 0.70).toFixed(1);
    else light = RECORD.light[i];
    return {
      temp: series.mean[i],
      min: series.min[i],
      max: series.max[i],
      humidity: humidity,
      light: light,
      imputed: RECORD.imputed.indexOf(i) !== -1
    };
  }


  function scarifyOutcome(method, intensity, n, isPY) {
    var survival, permeability;
    if (method === 'mechanical') {
      survival = intensity <= 3 ? 0.95 : intensity <= 6 ? 0.85 : intensity <= 8 ? 0.70 : 0.40;
      permeability = isPY ? (intensity <= 2 ? 0.2 : intensity <= 5 ? 0.6 : 0.9) : 1.0;
    } else if (method === 'hot_water') {
      survival = intensity <= 3 ? 0.95 : intensity <= 6 ? 0.80 : intensity <= 8 ? 0.50 : 0.15;
      permeability = isPY ? (intensity <= 2 ? 0.1 : intensity <= 5 ? 0.5 : 0.85) : 1.0;
    } else if (method === 'acid') {
      survival = intensity <= 3 ? 0.90 : intensity <= 6 ? 0.75 : intensity <= 8 ? 0.55 : 0.20;
      permeability = isPY ? (intensity <= 2 ? 0.3 : intensity <= 6 ? 0.7 : 0.95) : 1.0;
    } else {
      return null;
    }
    var surviving = Math.round(n * survival);
    return { surviving: surviving, permeable: Math.round(surviving * permeability) };
  }

  root.DormancyEngine = {
    DAYS_IN_MONTH: DAYS_IN_MONTH,
    MONTH_NAMES: MONTH_NAMES,
    SEASONS: SEASONS,
    DORMANCY: DORMANCY,
    COMPARTMENTS: COMPARTMENTS,
    BENCH_CAPACITY: BENCH_CAPACITY,
    MAX_CONCURRENT_LOTS: MAX_CONCURRENT_LOTS,
    RECORD_DAYS: RECORD_DAYS,
    MISSION_DAYS: MISSION_DAYS,
    weatherRand: weatherRand,
    recordIndex: recordIndex,
    dayToCalendar: dayToCalendar,
    dayToMonth: dayToMonth,
    computeChillUnits: computeChillUnits,
    getMoistureDecay: getMoistureDecay,
    getEnvironment: getEnvironment,
    scarifyOutcome: scarifyOutcome
  };
})(typeof self !== 'undefined' ? self : this);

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

  // --- Dormancy class configs ---
  var DORMANCY = {
    PD: {
      label: 'Physiological Dormancy',
      germ_prob: 0.08,
      germ_min_temp: 3,
      exam_external: 'Coat soft, smooth, uniformly coloured. Surface yields slightly under fingernail pressure. Hilum clearly visible. Seed weight moderate for size.',
      exam_water: 'Seeds sink and begin to swell within a few hours. Surface becomes slightly tacky. Seed weight noticeably increases after 24h soak.',
      exam_cross: 'Embryo fully formed. Cotyledons fill the seed cavity completely. Internal tissue appears intact and well-differentiated. Endosperm minimal or absent.',
      hint: 'Cold stratification may release internal inhibition.'
    },
    MD: {
      label: 'Morphological Dormancy',
      germ_prob: 0.10,
      germ_min_temp: 10,
      exam_external: 'Coat papery, thin. Seed feels unusually light for its size. Surface dull, matte finish. Hilum visible.',
      exam_water: 'Seeds absorb water steadily over 24h. Noticeable swelling. No unusual surface changes observed.',
      exam_cross: 'Embryo small and poorly differentiated. Cotyledons rudimentary, not filling seed cavity. Large endosperm mass surrounds the embryo.',
      hint: 'Warm moist conditions allow embryo growth. Patience.'
    },
    MPD: {
      label: 'Morphophysiological Dormancy',
      germ_prob: 0.05,
      germ_min_temp: 10,
      exam_external: 'Coat soft, papery texture. Seed feels relatively light for its size. Surface lacks any glossy sheen. No surface cracking or damage visible.',
      exam_water: 'Seeds take up water gradually. Mild swelling observed after 24h. No dramatic surface changes.',
      exam_cross: 'Embryo small, undifferentiated. Cotyledons rudimentary, not filling seed cavity. Substantial endosperm surrounds the embryo.',
      hint: 'Complex dormancy. May require sequential warm then cold treatment.'
    },
    PY: {
      label: 'Physical Dormancy',
      germ_prob: 0.12,
      germ_min_temp: 10,
      exam_external: 'Coat very hard, smooth, glossy. Resists fingernail pressure firmly. Uniform surface with no obvious entry points. Hilum may be recessed.',
      exam_water: 'Seeds remain at surface, floating. No visible swelling after 24h. Surface appearance and weight unchanged.',
      exam_cross: 'Embryo well-formed. Cotyledons fill the seed cavity. Internal tissues appear mature and intact. Endosperm minimal or absent.',
      hint: 'Physical barrier must be breached. Scarification required.'
    },
    PY_PD: {
      label: 'Combinational Dormancy (PY+PD)',
      germ_prob: 0.08,
      germ_min_temp: 10,
      exam_external: 'Coat hard, smooth, glossy. Resists scratching and fingernail pressure. Solid weight for its size. Hilum recessed or plugged.',
      exam_water: 'Seeds remain at surface with no swelling after 24h. Coat and surface appearance unchanged.',
      exam_cross: 'Embryo fully formed. Cotyledons well-developed, filling the seed cavity. Internal tissues appear mature. Endosperm minimal.',
      hint: 'Both physical and physiological barriers present. Scarify first, then stratify.'
    }
  };

  // --- ARGUS-derived monthly environmental profiles ---
  // Computed from probe-telemetry.csv (2022-2024, 1,096 daily rows).
  // warm_bench = lab_temp; biodome = dome_temp; outside = surface_temp.
  // fridge: ARGUS cold_store (~14-22C) is a building room, not a refrigerator;
  //         use simulated constant ~4C profile for the game's walk-in cooler.
  var MONTHLY_PROFILES = {
    warm_bench: [
      {mean: 6.7, min: 4.6, max: 13.2}, {mean: 7.7,  min: 4.2,  max: 15.9},
      {mean:10.4, min: 5.0, max: 21.5}, {mean:11.4,  min: 5.7,  max: 22.0},
      {mean:17.1, min: 9.7, max: 29.1}, {mean:19.6,  min:12.5,  max: 31.1},
      {mean:22.9, min:15.2, max: 34.1}, {mean:21.9,  min:15.6,  max: 31.9},
      {mean:18.1, min:12.6, max: 27.7}, {mean:13.5,  min: 8.9,  max: 22.3},
      {mean: 8.0, min: 4.7, max: 15.5}, {mean: 6.7,  min: 4.4,  max: 11.9}
    ],
    biodome: [
      {mean: 4.5, min: 1.5, max:  9.0}, {mean: 4.1,  min: 1.3,  max:  8.0},
      {mean: 6.2, min: 2.6, max: 11.3}, {mean: 8.0,  min: 3.9,  max: 13.6},
      {mean:12.9, min: 8.3, max: 19.1}, {mean:15.5,  min:11.0,  max: 21.6},
      {mean:19.1, min:13.9, max: 25.3}, {mean:18.8,  min:14.3,  max: 24.4},
      {mean:15.5, min:11.5, max: 20.9}, {mean:11.2,  min: 7.6,  max: 16.3},
      {mean: 5.4, min: 2.6, max:  9.2}, {mean: 4.4,  min: 2.0,  max:  7.6}
    ],
    outside: [
      {mean: 5.6, min: 3.7, max:  8.1}, {mean: 5.9,  min: 3.6,  max:  9.0},
      {mean: 7.6, min: 4.8, max: 11.7}, {mean: 9.1,  min: 5.8,  max: 13.3},
      {mean:14.0, min:10.2, max: 18.9}, {mean:16.6,  min:12.8,  max: 21.5},
      {mean:18.5, min:14.8, max: 22.9}, {mean:20.0,  min:16.2,  max: 24.9},
      {mean:16.9, min:13.5, max: 21.5}, {mean:12.5,  min: 9.7,  max: 16.9},
      {mean: 6.9, min: 4.7, max: 10.2}, {mean: 6.0,  min: 4.0,  max:  8.8}
    ],
    fridge: [
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0},
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0},
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0},
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0},
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0},
      {mean:4.0, min:3.0, max:5.0}, {mean:4.0, min:3.0, max:5.0}
    ]
  };

  // Monthly scalars: humidity (biodome, %) and light (surface, lux-proxy), Jan=0
  var MONTHLY_HUMIDITY = [38.8, 36.3, 36.0, 37.5, 47.3, 52.0, 53.1, 61.2, 59.1, 53.4, 46.8, 36.0];
  var MONTHLY_LIGHT    = [28.3, 59.9,111.2,148.9,212.0,223.6,214.9,196.7,145.9, 84.1, 43.1, 23.3];

  var MOISTURE_DECAY = { fridge: 2, warm_bench: 4, biodome: 5, outside: 7 };

  // --- Seeded PRNG (sin-hash, deterministic per seed) ---
  function weatherRand(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Day-of-year (1-365) -> fractional month position for smooth interpolation
  function dayToMonthFrac(dayOfYear) {
    var day = Math.max(1, Math.min(dayOfYear, 365));
    var cumulative = 0;
    for (var m = 0; m < 12; m++) {
      var dim = DAYS_IN_MONTH[m];
      if (day <= cumulative + dim) {
        return { month: m, frac: (day - cumulative - 0.5) / dim };
      }
      cumulative += dim;
    }
    return { month: 11, frac: 1.0 };
  }

  function dayToMonth(day) {
    var cumulative = 0;
    for (var m = 0; m < 12; m++) {
      cumulative += DAYS_IN_MONTH[m];
      if (day <= cumulative) return m;
    }
    return 11;
  }

  function interpProfile(profiles, month, frac) {
    var p0 = profiles[month];
    var p1 = profiles[(month + 1) % 12];
    var t = Math.max(0, Math.min(1, frac));
    return {
      mean: p0.mean + (p1.mean - p0.mean) * t,
      min:  p0.min  + (p1.min  - p0.min)  * t,
      max:  p0.max  + (p1.max  - p0.max)  * t
    };
  }

  // Sample a daily temperature with seeded gaussian-like variation (CLT approx)
  function sampleTemp(profile, seed) {
    var r = (weatherRand(seed) + weatherRand(seed + 1e5) +
             weatherRand(seed + 2e5) + weatherRand(seed + 3e5)) / 4;
    var z = (r - 0.5) * 3.46;
    var sigma = (profile.max - profile.min) / 5;
    var temp = profile.mean + z * sigma;
    return +Math.min(profile.max + 1, Math.max(profile.min - 1, temp)).toFixed(1);
  }

  function sampleScalar(base, seed, spread) {
    var r = weatherRand(seed);
    return +(base * (1 + (r - 0.5) * spread)).toFixed(1);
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

  // Full environment for a compartment on a given day-of-year.
  // weatherSeed is a per-game constant so a save replays the same weather.
  function getEnvironment(compartment, dayOfYear, weatherSeed) {
    var seed = (weatherSeed || 12345) + dayOfYear * 997;
    var mf = dayToMonthFrac(dayOfYear);
    var profiles = MONTHLY_PROFILES[compartment] || MONTHLY_PROFILES.warm_bench;
    var profile = interpProfile(profiles, mf.month, mf.frac);
    var temp = sampleTemp(profile, seed);

    var humidity;
    if (compartment === 'fridge') {
      humidity = sampleScalar(92, seed + 1e6, 0.03);
    } else if (compartment === 'warm_bench') {
      humidity = sampleScalar(60, seed + 1e6, 0.10);
    } else {
      var h0 = MONTHLY_HUMIDITY[mf.month];
      var h1 = MONTHLY_HUMIDITY[(mf.month + 1) % 12];
      var hBase = h0 + (h1 - h0) * Math.max(0, Math.min(1, mf.frac));
      var spread = (compartment === 'outside') ? 0.25 : 0.15;
      humidity = sampleScalar(hBase, seed + 1e6, spread);
    }

    var light;
    if (compartment === 'fridge') {
      light = 0;
    } else if (compartment === 'warm_bench') {
      light = sampleScalar(80, seed + 2e6, 0.10);
    } else {
      var l0 = MONTHLY_LIGHT[mf.month];
      var l1 = MONTHLY_LIGHT[(mf.month + 1) % 12];
      var lBase = l0 + (l1 - l0) * Math.max(0, Math.min(1, mf.frac));
      var lScale = (compartment === 'biodome') ? 0.70 : 1.0;
      var lSpread = (compartment === 'outside') ? 0.30 : 0.20;
      light = sampleScalar(lBase * lScale, seed + 2e6, lSpread);
    }

    return { temp: temp, humidity: +humidity, light: +light };
  }

  // Scarification outcome for n seeds. Pure: no state, no seed accounting.
  // isPY gates the permeability curve; seeds with no physical barrier are
  // already permeable, so treatment cannot improve them.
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
    DORMANCY: DORMANCY,
    MONTHLY_PROFILES: MONTHLY_PROFILES,
    MONTHLY_HUMIDITY: MONTHLY_HUMIDITY,
    MONTHLY_LIGHT: MONTHLY_LIGHT,
    weatherRand: weatherRand,
    dayToMonthFrac: dayToMonthFrac,
    dayToMonth: dayToMonth,
    interpProfile: interpProfile,
    sampleTemp: sampleTemp,
    sampleScalar: sampleScalar,
    computeChillUnits: computeChillUnits,
    getMoistureDecay: getMoistureDecay,
    getEnvironment: getEnvironment,
    scarifyOutcome: scarifyOutcome
  };
})(typeof self !== 'undefined' ? self : this);

// Radicle Game Engine v0.3
// All game state lives in localStorage. R is for data science exercises only.
(function() {
  var GAME_KEY = 'radicle_game';
  var BENCH_KEY = 'radicle_bench';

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
  // Format: [{mean, min, max}, ...] indices 0-11 = Jan-Dec.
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

  // Monthly scalars: humidity (biodome, %) and light (surface, lux-proxy) -- Jan=0, Dec=11
  var MONTHLY_HUMIDITY = [38.8, 36.3, 36.0, 37.5, 47.3, 52.0, 53.1, 61.2, 59.1, 53.4, 46.8, 36.0];
  var MONTHLY_LIGHT    = [28.3, 59.9,111.2,148.9,212.0,223.6,214.9,196.7,145.9, 84.1, 43.1, 23.3];
  var DAYS_IN_MONTH    = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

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

  // Interpolate between adjacent monthly profiles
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

  // Sample a daily temperature from profile with seeded gaussian-like variation (CLT approx)
  function sampleTemp(profile, seed) {
    var r = (weatherRand(seed) + weatherRand(seed + 1e5) +
             weatherRand(seed + 2e5) + weatherRand(seed + 3e5)) / 4;
    var z = (r - 0.5) * 3.46; // scale to ~N(0,1)
    var sigma = (profile.max - profile.min) / 5;
    var temp = profile.mean + z * sigma;
    return +Math.min(profile.max + 1, Math.max(profile.min - 1, temp)).toFixed(1);
  }

  // Sample humidity or light with mild proportional variation
  function sampleScalar(base, seed, spread) {
    var r = weatherRand(seed);
    return +(base * (1 + (r - 0.5) * spread)).toFixed(1);
  }

  // Utah chill unit model (simplified to daily granularity)
  function computeChillUnits(temp) {
    if (temp < 0)   return 0;
    if (temp < 1.5) return 0.5;
    if (temp <= 7)  return 1.0;
    if (temp <= 13) return 0.5;
    if (temp <= 16) return 0;
    return -0.5; // >16C removes chill (Utah model)
  }

  // Full environment object: {temp, humidity, light}
  // weatherSeed: per-game constant from state.weather_seed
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

  // Stub: curveball events (heat wave, frost, power outage) -- returns null for now
  function getEnvironmentEvent(dayOfYear) {
    return null;
  }

  // --- Seed morphology generator (per-packet variation) ---
  function generateMorphology(dormancy_class, family) {
    var base = {
      coat_hardness: 'soft',
      coat_color: 'brown',
      shape: 'ovoid',
      size_mm: Math.round(3 + Math.random() * 8),
      hilum_visible: true
    };
    if (dormancy_class === 'PY' || dormancy_class === 'PY_PD') {
      base.coat_hardness = 'hard';
      base.coat_color = ['dark brown', 'black', 'glossy brown'][Math.floor(Math.random() * 3)];
    }
    if (family === 'Fabaceae') {
      base.shape = ['kidney-shaped', 'ovoid', 'reniform'][Math.floor(Math.random() * 3)];
    } else if (family === 'Apiaceae') {
      base.shape = 'elongated';
      base.size_mm = Math.round(2 + Math.random() * 4);
    } else if (family === 'Ranunculaceae') {
      base.shape = ['ovoid', 'achene'][Math.floor(Math.random() * 2)];
    }
    return base;
  }

  // Backward-compatible wrapper: returns temp as a number (weatherSeed=0 gives repeatable default)
  function getCompartmentTemp(compartment, day) {
    return getEnvironment(compartment, day, 0).temp;
  }

  function getCompartmentLabel(compartment) {
    return { fridge: 'Cold Storage', warm_bench: 'Propagation Lab',
             biodome: 'Biodome', outside: 'Planet Surface' }[compartment] || 'Unknown';
  }

  function getMoistureDecay(compartment) {
    return { fridge: 2, warm_bench: 4, biodome: 5, outside: 7 }[compartment] || 4;
  }

  function dayToMonth(day) {
    var cumulative = 0;
    for (var m = 0; m < 12; m++) {
      cumulative += DAYS_IN_MONTH[m];
      if (day <= cumulative) return m;
    }
    return 11;
  }

  // --- State management ---
  function loadGame() {
    try {
      var s = localStorage.getItem(GAME_KEY);
      var g = s ? JSON.parse(s) : null;
      if (g && g.packets) return g;
      return newGame();
    } catch (e) {
      return newGame();
    }
  }

  function newGame() {
    return {
      day: 1,
      weather_seed: Math.round(Math.random() * 1e8),
      packets: {},
      pots: {},
      assigned_taxa: [],
      pot_counter: 0,
      settings: { simplified_watering: true },
      score: { germinations: 0, seed_used: 0, seed_wasted: 0, genus_correct: 0 },
      log: [{ day: 1, text: 'Terminal activated. Dewey rebooting...' }]
    };
  }

  function saveGame(state) {
    localStorage.setItem(GAME_KEY, JSON.stringify(state));
    syncBench(state);
  }

  function syncBench(state) {
    var bench;
    try {
      var b = localStorage.getItem(BENCH_KEY);
      bench = b ? JSON.parse(b) : {};
    } catch (e) { bench = {}; }
    bench.day = state.day;
    bench.log = state.log.slice(-50);
    bench.pots = Object.keys(state.pots).map(function(pid) {
      var p = state.pots[pid];
      return { id: p.id, status: p.status, compartment: p.compartment,
               germinated: p.germinated_count, seeds: p.seed_count,
               moisture: p.moisture };
    });
    bench.packets = Object.keys(state.packets).map(function(kid) {
      var pk = state.packets[kid];
      return { id: pk.id, total: pk.total_seed, remaining: pk.seed_remaining, sorted: pk.sorted };
    });
    localStorage.setItem(BENCH_KEY, JSON.stringify(bench));
  }

  // --- Packet assignment ---
  function assignPackets(state, taxaArray, count) {
    var available = taxaArray.filter(function(t) {
      return state.assigned_taxa.indexOf(t.id) === -1;
    });
    shuffle(available);
    var picked = available.slice(0, Math.min(count, available.length));
    var newIds = [];

    for (var i = 0; i < picked.length; i++) {
      var t = picked[i];
      var seedCount = 30 + Math.floor(Math.random() * 71);
      var pktNum = Object.keys(state.packets).length + 1;
      var pktId = 'PKT-' + String(pktNum).padStart(3, '0');

      state.packets[pktId] = {
        id: pktId,
        taxon_id: t.id,
        taxon: t.taxon,
        genus: t.genus,
        family: t.family,
        dormancy_class: t.dormancy_class,
        dormancy_level: t.dormancy_level || 'not specified',
        treatment: t.treatment,
        chill_days_req: parseInt(t.chill_days_req) || 0,
        warm_days_req: parseInt(t.warm_days_req) || 0,
        needs_scarification: String(t.needs_scarification) === 'TRUE',
        total_seed: seedCount,
        seed_remaining: seedCount,
        sorted: false,
        viable_pct: 0.6 + Math.random() * 0.35,
        scarified_count: 0,
        morphology: generateMorphology(t.dormancy_class, t.family),
        identified: false
      };
      state.assigned_taxa.push(t.id);
      newIds.push(pktId);
      state.log.push({ day: state.day, text: 'Biobank packet recovered: ' + pktId });
    }
    return newIds;
  }

  // --- Sorting ---
  function sortSeeds(state, packetId, viable, questionable, discard) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    if (pkt.sorted) return { success: false, msg: 'Already sorted.' };
    var total = viable + questionable + discard;
    if (total !== pkt.total_seed) {
      return { success: false, msg: 'Must sort all ' + pkt.total_seed + ' seeds. You sorted ' + total + '.' };
    }
    var actualViable = Math.round(pkt.total_seed * pkt.viable_pct);
    var accuracy = Math.max(0, 1 - Math.abs(viable - actualViable) / pkt.total_seed);

    pkt.sorted = true;
    pkt.seed_remaining = viable + questionable;
    state.score.seed_wasted += discard;
    state.log.push({ day: state.day, text: pkt.id + ' sorted. ' + (viable + questionable) + ' usable, ' + discard + ' discarded. Accuracy: ' + Math.round(accuracy * 100) + '%' });
    return { success: true, accuracy: Math.round(accuracy * 100), msg: 'Sorted. Viable: ' + viable + ' | Questionable: ' + questionable + ' | Discarded: ' + discard + ' | Accuracy: ' + Math.round(accuracy * 100) + '%' };
  }

  // --- Examination ---
  function examineSeeds(state, packetId, examType) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    var dc = DORMANCY[pkt.dormancy_class] || DORMANCY.PD;
    var morph = pkt.morphology || {};

    if (examType === 'external') {
      return {
        success: true, cost: 0,
        msg: '=== EXTERNAL EXAMINATION ===\n\n' +
          'Coat: ' + (morph.coat_hardness || 'unknown') + ', ' + (morph.coat_color || 'brown') + '\n' +
          'Shape: ' + (morph.shape || 'ovoid') + '\n' +
          'Size: ~' + (morph.size_mm || 5) + 'mm\n' +
          'Hilum: ' + (morph.hilum_visible ? 'visible' : 'obscured') + '\n\n' +
          dc.exam_external + '\n\nCost: 0 seeds'
      };
    }
    if (examType === 'water_test') {
      advanceDay(state, 1);
      state.log.push({ day: state.day, text: pkt.id + ': water immersion test complete. Seeds soaked 24h (non-destructive). 1 day elapsed.' });
      return {
        success: true, cost: '1 day',
        msg: '=== WATER IMMERSION TEST (24h) ===\n\n' +
          dc.exam_water + '\n\n' +
          dc.hint + '\n\nCost: 1 day elapsed (seeds returned to packet)'
      };
    }
    if (examType === 'cross_section') {
      if (pkt.seed_remaining < 1) return { success: false, msg: 'Need at least 1 seed for cross-section.' };
      pkt.seed_remaining -= 1;
      state.score.seed_used += 1;
      state.log.push({ day: state.day, text: pkt.id + ': cross-section consumed 1 seed.' });
      return {
        success: true, cost: 1,
        msg: '=== CROSS-SECTION ANALYSIS ===\n\n' +
          dc.exam_cross + '\n\n' +
          dc.hint + '\n\nCost: 1 seed consumed'
      };
    }
    return { success: false, msg: 'Unknown examination type.' };
  }

  // --- Scarification ---
  function scarifySeeds(state, packetId, method, intensity, seedCount) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    if (seedCount > pkt.seed_remaining) return { success: false, msg: 'Not enough seeds. Have ' + pkt.seed_remaining + '.' };

    var isPY = pkt.dormancy_class === 'PY' || pkt.dormancy_class === 'PY_PD';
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
      return { success: false, msg: 'Unknown scarification method.' };
    }

    var surviving = Math.round(seedCount * survival);
    var permeable = Math.round(surviving * permeability);
    var destroyed = seedCount - surviving;

    pkt.seed_remaining -= seedCount;
    pkt.scarified_count += permeable;
    pkt.seed_remaining += surviving;
    state.score.seed_wasted += destroyed;
    state.score.seed_used += seedCount;

    var methodLabel = { mechanical: 'Mechanical', hot_water: 'Hot water', acid: 'Acid bath' }[method];
    state.log.push({ day: state.day, text: pkt.id + ': ' + methodLabel + ' scarification (' + intensity + '/10). ' + surviving + ' survived, ' + destroyed + ' destroyed, ' + permeable + ' now permeable.' });

    return {
      success: true,
      surviving: surviving,
      permeable: permeable,
      destroyed: destroyed,
      msg: methodLabel + ' scarification (intensity ' + intensity + '/10):\n' +
        surviving + ' survived, ' + destroyed + ' destroyed.\n' +
        permeable + ' seeds now permeable.' +
        (destroyed > 0 ? '\nWARNING: ' + destroyed + ' seeds lost to treatment damage.' : '') +
        (!isPY ? '\nNote: these seeds did not have a physical coat barrier. Scarification was unnecessary.' : '')
    };
  }

  // --- Sowing ---
  function sowSeeds(state, packetId, seedCount, compartment, media, depth, light) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    if (seedCount > pkt.seed_remaining) return { success: false, msg: 'Not enough seeds. Have ' + pkt.seed_remaining + '.' };

    state.pot_counter += 1;
    var potId = 'POT-' + String(state.pot_counter).padStart(4, '0');
    var scarified = pkt.scarified_count >= seedCount;
    if (scarified) pkt.scarified_count -= seedCount;

    state.pots[potId] = {
      id: potId,
      packet_id: packetId,
      taxon_id: pkt.taxon_id,
      taxon: pkt.taxon,
      dormancy_class: pkt.dormancy_class,
      chill_days_req: pkt.chill_days_req,
      warm_days_req: pkt.warm_days_req,
      needs_scarification: pkt.needs_scarification,
      seed_count: seedCount,
      alive_count: seedCount,
      compartment: compartment,
      media: media,
      depth: light ? 0 : depth,
      light: light,
      scarified: scarified,
      day_sown: state.day,
      day_last_checked: state.day,
      moisture: 65,
      chill_days: 0,
      chill_units: 0,
      chill_units_post_warm: 0,
      warm_days: 0,
      warm_degree_days: 0,
      warm_phase_done: parseInt(pkt.warm_days_req) === 0,
      moisture_integral: 65,
      dormancy_broken: false,
      germinated_count: 0,
      dead_count: 0,
      status: 'dormant'
    };

    pkt.seed_remaining -= seedCount;
    state.score.seed_used += seedCount;

    state.log.push({ day: state.day, text: potId + ' sown: ' + seedCount + ' seeds from ' + packetId + ' in ' + getCompartmentLabel(compartment) + '. ' + media + ', ' + (light ? 'surface sow' : depth + 'mm depth') + '.' + (scarified ? ' (Scarified)' : '') });

    return {
      success: true,
      pot_id: potId,
      msg: 'Sown ' + seedCount + ' seeds in ' + potId + '\n' +
        'Compartment: ' + getCompartmentLabel(compartment) + '\n' +
        'Media: ' + media + '\n' +
        'Depth: ' + (light ? 'surface (light exposed)' : depth + 'mm') + '\n' +
        (scarified ? 'Seeds were scarified.\n' : '') +
        'Moisture: 65%\n' +
        'Monitoring initiated.'
    };
  }

  // --- Watering ---
  function waterPot(state, potId, amount) {
    var pot = state.pots[potId];
    if (!pot) return { success: false, msg: 'Unknown pot.' };
    if (pot.status === 'failed') return { success: false, msg: pot.id + ' has failed. Nothing to water.' };
    if (state.settings && state.settings.simplified_watering) {
      return { success: true, msg: 'Simplified watering active. Moisture held at 55%.' };
    }

    var before = pot.moisture;
    pot.moisture = Math.min(100, pot.moisture + amount);
    var after = pot.moisture;

    var statusMsg;
    if (after > 85) statusMsg = 'WARNING: Overwatered. Rot risk.';
    else if (after >= 40 && after <= 65) statusMsg = 'Optimal moisture range.';
    else if (after >= 20) statusMsg = 'Adequate moisture.';
    else statusMsg = 'Still too dry.';

    return { success: true, msg: pot.id + ': Moisture ' + Math.round(before) + '% -> ' + Math.round(after) + '%. ' + statusMsg };
  }

  // --- Germination engine (per-pot, per-day) ---
  // weatherSeed: state.weather_seed (per-game constant for deterministic weather)
  function checkGermination(pot, day, weatherSeed, state) {
    if (pot.status === 'failed' || pot.status === 'complete') return;

    var env = getEnvironment(pot.compartment, day, weatherSeed || 0);
    var temp = env.temp;

    // --- Migrate old pots that lack new accumulation fields ---
    if (pot.chill_units === undefined) {
      pot.chill_units = pot.chill_days || 0;
    }
    if (pot.warm_degree_days === undefined) {
      pot.warm_degree_days = (pot.warm_days || 0) * 10;
    }
    if (pot.moisture_integral === undefined) {
      pot.moisture_integral = pot.moisture;
    }
    if (pot.warm_phase_done === undefined) {
      pot.warm_phase_done = (pot.warm_days_req === 0) ||
                            ((pot.warm_days || 0) >= pot.warm_days_req);
    }
    if (pot.chill_units_post_warm === undefined) {
      pot.chill_units_post_warm = pot.warm_phase_done ? (pot.chill_days || 0) : 0;
    }

    // --- Utah chill unit accumulation (capped at 0 minimum) ---
    var dailyChill = computeChillUnits(temp);
    pot.chill_units = Math.max(0, pot.chill_units + dailyChill);

    // --- MPD warm-phase tracking (must complete before chill counts for sequence) ---
    if (!pot.warm_phase_done && pot.warm_days_req > 0) {
      var baseTemp = 10;
      pot.warm_degree_days += Math.max(0, temp - baseTemp);
      pot.warm_days = Math.floor(pot.warm_degree_days / 10);
      if (pot.warm_days >= pot.warm_days_req) {
        pot.warm_phase_done = true;
      }
    } else if (pot.warm_phase_done || pot.warm_days_req === 0) {
      // Warm phase done or not needed: accumulate warm dd for display, cap warm_days
      var baseTemp2 = 10;
      pot.warm_degree_days += Math.max(0, temp - baseTemp2);
      pot.warm_days = Math.floor(pot.warm_degree_days / 10);
    }

    // Post-warm chill: only accumulates after warm phase is satisfied (enforces sequence for MPD)
    if (pot.warm_phase_done) {
      pot.chill_units_post_warm = Math.max(0, pot.chill_units_post_warm + dailyChill);
    }

    // chill_days: display alias (floor of effective chill units)
    var effectiveChill = (pot.warm_days_req > 0) ? pot.chill_units_post_warm : pot.chill_units;
    pot.chill_days = Math.floor(effectiveChill);

    // --- Moisture integral (exponential moving average, weight 0.1) ---
    pot.moisture_integral = pot.moisture_integral * 0.9 + pot.moisture * 0.1;

    // --- Simplified watering: hold moisture at 55%, skip decay and stress ---
    var alive;
    var simplified = state && state.settings && state.settings.simplified_watering;
    if (simplified) {
      pot.moisture = 55;
    } else {
      // --- Moisture decay ---
      pot.moisture = Math.max(0, pot.moisture - getMoistureDecay(pot.compartment));

      // --- Moisture stress: seed death ---
      alive = pot.alive_count - pot.germinated_count - pot.dead_count;
      if (alive <= 0) { pot.status = 'failed'; return; }

      if (pot.moisture < 10 || pot.moisture > 92) {
        var deathChance = 0.08;
        for (var d = 0; d < alive; d++) {
          if (Math.random() < deathChance) { pot.dead_count++; }
        }
      } else if (pot.moisture < 20 || pot.moisture > 85) {
        var deathChance2 = 0.03;
        for (var d2 = 0; d2 < alive; d2++) {
          if (Math.random() < deathChance2) { pot.dead_count++; }
        }
      }
    }

    alive = pot.alive_count - pot.germinated_count - pot.dead_count;
    if (alive <= 0) { pot.status = 'failed'; return; }

    // --- Monthly degradation (stochastic viability loss, 1-3% per month per pot) ---
    if (pot.last_degradation_month === undefined) pot.last_degradation_month = -1;
    var currentMonth = dayToMonth(day);
    if (currentMonth !== pot.last_degradation_month) {
      pot.last_degradation_month = currentMonth;
      if (alive > 0) {
        var lossPct = 0.01 + Math.random() * 0.02;
        var lostSeeds = Math.round(alive * lossPct);
        if (lostSeeds > 0) {
          pot.dead_count += lostSeeds;
          if (lostSeeds > 1 && state) {
            state.log.push({ day: day, text: pot.id + ': Monthly degradation: ' + lostSeeds + ' seeds lost to entropy.' });
          }
        }
      }
    }

    alive = pot.alive_count - pot.germinated_count - pot.dead_count;
    if (alive <= 0) { pot.status = 'failed'; return; }

    // --- Dormancy break checks ---
    if (!pot.dormancy_broken) {
      var dc = pot.dormancy_class;
      var chillMet = effectiveChill >= pot.chill_days_req;
      if (dc === 'PD') {
        pot.dormancy_broken = chillMet;
      } else if (dc === 'MD') {
        pot.dormancy_broken = pot.warm_days >= pot.warm_days_req;
      } else if (dc === 'MPD') {
        if (pot.warm_days_req > 0 && pot.chill_days_req > 0) {
          // Sequential: warm phase must complete before chill counts
          pot.dormancy_broken = pot.warm_phase_done && chillMet;
        } else if (pot.warm_days_req > 0) {
          pot.dormancy_broken = pot.warm_days >= pot.warm_days_req;
        } else {
          pot.dormancy_broken = chillMet;
        }
      } else if (dc === 'PY') {
        pot.dormancy_broken = pot.scarified === true;
      } else if (dc === 'PY_PD') {
        pot.dormancy_broken = pot.scarified === true && chillMet;
      }
    }

    // --- Germination roll ---
    if (pot.dormancy_broken) {
      var cfg = DORMANCY[pot.dormancy_class] || DORMANCY.PD;
      if (temp < cfg.germ_min_temp) return;

      var baseProb = cfg.germ_prob;
      var mi = pot.moisture_integral;
      if (mi >= 40 && mi <= 65) {
        // optimal moisture history: full probability
      } else if (mi >= 20 && mi <= 85) {
        baseProb *= 0.5;
      } else {
        baseProb *= 0.1;
      }

      for (var s = 0; s < alive; s++) {
        if (Math.random() < baseProb) {
          pot.germinated_count++;
        }
      }
    }

    // --- Status update ---
    alive = pot.alive_count - pot.germinated_count - pot.dead_count;
    if (pot.dead_count >= pot.alive_count) {
      pot.status = 'failed';
    } else if (pot.germinated_count > 0 && pot.germinated_count >= pot.seed_count * 0.5) {
      pot.status = 'germinated';
    } else if (pot.germinated_count > 0) {
      pot.status = 'germinating';
    }
  }

  // --- Advance Day ---
  function advanceDay(state, days) {
    days = days || 1;
    var events = [];
    for (var d = 0; d < days; d++) {
      if (state.day >= 365) break;
      state.day++;

      var potIds = Object.keys(state.pots);
      for (var i = 0; i < potIds.length; i++) {
        var pot = state.pots[potIds[i]];
        var prevGerm = pot.germinated_count;
        var prevStatus = pot.status;
        checkGermination(pot, state.day, state.weather_seed, state);
        pot.day_last_checked = state.day;

        if (pot.germinated_count > prevGerm) {
          var newGerm = pot.germinated_count - prevGerm;
          state.score.germinations += newGerm;
          events.push({ day: state.day, text: pot.id + ': ' + newGerm + ' seed' + (newGerm > 1 ? 's' : '') + ' germinated! (' + pot.germinated_count + '/' + pot.seed_count + ' total)' });
        }
        if (pot.status === 'failed' && prevStatus !== 'failed') {
          events.push({ day: state.day, text: pot.id + ': All seeds lost. Pot failed.' });
        }
        if (pot.status === 'germinated' && prevStatus !== 'germinated') {
          events.push({ day: state.day, text: pot.id + ': STRONG GERMINATION. Over 50% emerged.' });
        }
      }

      if (events.length === 0) {
        state.log.push({ day: state.day, text: 'Day advanced. No changes observed.' });
      } else {
        for (var e = 0; e < events.length; e++) {
          state.log.push(events[e]);
        }
      }
    }
    return events;
  }

  // --- Signal (pot status indicator) ---
  function getSignal(pot) {
    if (!pot) return 'NO DATA';
    if (pot.status === 'failed') return 'SIGNAL LOST';
    if (pot.status === 'germinated') return 'STRONG SIGNAL';
    if (pot.status === 'germinating') return 'SIGNAL DETECTED';
    if (pot.dormancy_broken) return 'DORMANCY BROKEN';
    if (pot.moisture < 20 || pot.moisture > 85) return 'STRESS WARNING';
    return 'MONITORING';
  }

  // --- Identification guess ---
  function identifySpecimen(state, packetId, guessGenus) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    if (pkt.identified) return { success: false, msg: 'Already identified.' };

    var correct = guessGenus.toLowerCase().trim() === pkt.genus.toLowerCase().trim();
    pkt.identified = true;
    pkt.id_correct = correct;

    if (correct) {
      state.score.genus_correct++;
      state.log.push({ day: state.day, text: pkt.id + ': Specimen identified as ' + pkt.taxon + '. CORRECT.' });
      return { success: true, correct: true, msg: 'MATCH CONFIRMED.\n\nSpecimen: ' + pkt.taxon + '\nFamily: ' + pkt.family + '\nDormancy: ' + (DORMANCY[pkt.dormancy_class] || {}).label + '\n\nRecommended treatment: ' + pkt.treatment };
    }
    // Failed determination confirms family only. Genus, species and treatment stay
    // withheld: ship's records are intact at family level, corrupted below it.
    state.log.push({ day: state.day, text: pkt.id + ': Determination rejected (' + guessGenus + '). Family confirmed: ' + pkt.family + '.' });
    return {
      success: true, correct: false,
      msg: 'DETERMINATION REJECTED.\n\n' +
        'Your guess: ' + guessGenus + '\n\n' +
        'Cross-reference failed at genus level. Ship\'s records remain corrupted below family.\n\n' +
        'Family confirmed: ' + pkt.family + '\n\n' +
        'Genus and species records unrecoverable for this lot.'
    };
  }

  // --- CSV parser (for taxa.csv) ---
  function parseCSV(text) {
    var lines = text.trim().split('\n');
    if (lines.length < 2) return [];
    var headers = parseCSVLine(lines[0]);
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      var vals = parseCSVLine(lines[i]);
      if (vals.length < headers.length) continue;
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        obj[headers[j]] = vals[j];
      }
      if (obj.id) obj.id = parseInt(obj.id);
      rows.push(obj);
    }
    return rows;
  }

  function parseCSVLine(line) {
    var result = [];
    var current = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQuotes) {
        if (ch === '"' && i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
    }
    result.push(current.trim());
    return result;
  }

  function checkoutPacket(state, taxon) {
    if (state.assigned_taxa.indexOf(taxon.id) !== -1) {
      return { success: false, msg: 'Already checked out.' };
    }
    var seedCount = 30 + Math.floor(Math.random() * 71);
    var pktNum = Object.keys(state.packets).length + 1;
    var pktId = 'PKT-' + String(pktNum).padStart(3, '0');
    state.packets[pktId] = {
      id: pktId,
      taxon_id: taxon.id,
      taxon: taxon.taxon,
      genus: taxon.genus,
      family: taxon.family,
      dormancy_class: taxon.dormancy_class,
      dormancy_level: taxon.dormancy_level || 'not specified',
      treatment: taxon.treatment,
      chill_days_req: parseInt(taxon.chill_days_req) || 0,
      warm_days_req: parseInt(taxon.warm_days_req) || 0,
      needs_scarification: String(taxon.needs_scarification) === 'TRUE',
      total_seed: seedCount,
      seed_remaining: seedCount,
      sorted: false,
      viable_pct: 0.6 + Math.random() * 0.35,
      scarified_count: 0,
      morphology: generateMorphology(taxon.dormancy_class, taxon.family),
      identified: false
    };
    state.assigned_taxa.push(taxon.id);
    state.log.push({ day: state.day, text: 'Checked out from Seed Locker: ' + pktId + ' (Seed Lot #' + taxon.id + ')' });
    return { success: true, packetId: pktId, seedCount: seedCount };
  }

  // --- Utility ---
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
  }

  // --- Public API ---
  window.RadicleGame = {
    load: loadGame,
    save: saveGame,
    newGame: newGame,
    advanceDay: advanceDay,
    assignPackets: assignPackets,
    sortSeeds: sortSeeds,
    examineSeeds: examineSeeds,
    scarifySeeds: scarifySeeds,
    sowSeeds: sowSeeds,
    waterPot: waterPot,
    identifySpecimen: identifySpecimen,
    getSignal: getSignal,
    getCompartmentTemp: getCompartmentTemp,
    getEnvironment: getEnvironment,
    getEnvironmentEvent: getEnvironmentEvent,
    getCompartmentLabel: getCompartmentLabel,
    parseCSV: parseCSV,
    DORMANCY: DORMANCY,
    MONTHLY_PROFILES: MONTHLY_PROFILES,
    checkoutPacket: checkoutPacket,
    syncBench: syncBench
  };
})();

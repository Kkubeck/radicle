// Radicle Game Engine v0.3
// All game state lives in localStorage. R is for data science exercises only.
(function() {
  var GAME_KEY = 'radicle_game';
  var BENCH_KEY = 'radicle_bench';

  // --- Shared dormancy model -------------------------------------------
  // The biology lives in dormancy-engine.js so the Monte Carlo simulator
  // in simulate.qmd can load the identical model via importScripts().
  // Do not reintroduce local copies of these: two copies silently drift.
  var ENGINE = (typeof self !== 'undefined' ? self : this).DormancyEngine;

  var DORMANCY           = ENGINE.DORMANCY;
  var COMPARTMENTS       = ENGINE.COMPARTMENTS;
  var DAYS_IN_MONTH      = ENGINE.DAYS_IN_MONTH;
  var computeChillUnits  = ENGINE.computeChillUnits;
  var getEnvironment     = ENGINE.getEnvironment;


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

  // Draw a viability fraction for a taxon using the game's seeded PRNG so that
  // the same save seed plus the same taxon always yields the same number.
  // Uses ENGINE.weatherRand, which is the existing sin-hash already used for
  // deterministic weather; do not introduce a second PRNG.
  function drawViability(taxon, weatherSeed) {
    var vMin = (typeof taxon.viability_min === 'number') ? taxon.viability_min : 0.60;
    var vMax = (typeof taxon.viability_max === 'number') ? taxon.viability_max : 0.95;
    return vMin + ENGINE.weatherRand((weatherSeed || 0) + (taxon.id || 0) * 9973) * (vMax - vMin);
  }

  // Backward-compatible wrapper: returns temp as a number (weatherSeed=0 gives repeatable default)
  function getCompartmentTemp(compartment, day) {
    return getEnvironment(compartment, day, 0).temp;
  }

  function getCompartmentLabel(compartment) {
    return { fridge: 'Cold Storage', warm_bench: 'Propagation Lab',
             biodome: 'Biodome', outside: 'Planet Surface' }[compartment] || 'Unknown';
  }

  var getMoistureDecay = ENGINE.getMoistureDecay;
  var dayToMonth       = ENGINE.dayToMonth;

  // --- State management ---
  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  // A save is only usable if the containers the render code iterates actually
  // exist and are the right shape. A half-edited localStorage value that merely
  // has a truthy `packets` throws deep inside rendering and leaves a blank page
  // with no recovery path, so reject it here and start clean instead.
  function validateGame(g) {
    return isPlainObject(g) &&
           typeof g.day === 'number' &&
           isPlainObject(g.packets) &&
           isPlainObject(g.pots) &&
           isPlainObject(g.score) &&
           Array.isArray(g.assigned_taxa) &&
           Array.isArray(g.log);
  }

  function loadGame() {
    try {
      var s = localStorage.getItem(GAME_KEY);
      var g = s ? JSON.parse(s) : null;
      if (validateGame(g)) return g;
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
      trials: {},
      lot_notes: {},
      identified_taxa: {},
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
        viable_pct: drawViability(t, state.weather_seed),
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
          dc.exam_water + '\n\nCost: 1 day elapsed (seeds returned to packet)'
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
          dc.exam_cross + '\n\nCost: 1 seed consumed'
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
    var outcome = ENGINE.scarifyOutcome(method, intensity, seedCount, isPY);
    if (!outcome) return { success: false, msg: 'Unknown scarification method.' };

    var surviving = outcome.surviving;
    var permeable = outcome.permeable;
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
        permeable + ' seeds now permeable.\n' +
        'Treated pool for ' + pkt.id + ' is now ' + pkt.scarified_count + ' seed.\n' +
        'Sow up to ' + pkt.scarified_count + ' at the Sow station to carry the treatment into a pot.' +
        (destroyed > 0 ? '\nWARNING: ' + destroyed + ' seeds lost to treatment damage.' : '') +
        (!isPY ? '\nNote: these seeds did not have a physical coat barrier. Scarification was unnecessary.' : '')
    };
  }

  // --- Sowing ---
  function sowSeeds(state, packetId, seedCount, compartment, media, depth, light) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    if (seedCount > pkt.seed_remaining) return { success: false, msg: 'Not enough seeds. Have ' + pkt.seed_remaining + '.' };

    if (benchFree(state, compartment) < 1) {
      return { success: false, msg: getCompartmentLabel(compartment) + ' is full (' +
        benchCapacity(compartment) + ' of ' + benchCapacity(compartment) + ' slots used).\n' +
        'Discard a spent pot there, or sow into another compartment.' };
    }

    state.pot_counter += 1;
    var potId = 'POT-' + String(state.pot_counter).padStart(4, '0');
    var scarified = pkt.scarified_count >= seedCount;
    if (scarified) pkt.scarified_count -= seedCount;

    // Replicate number is issued per packet and never reused, so discarding one
    // replicate does not renumber its siblings. Splitting a lot across
    // treatments is the point of the exercise; the labels have to stay stable
    // for the comparison to mean anything.
    pkt.rep_counter = (pkt.rep_counter || 0) + 1;

    state.pots[potId] = {
      id: potId,
      packet_id: packetId,
      taxon_id: pkt.taxon_id,
      taxon: pkt.taxon,
      replicate: pkt.rep_counter,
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
      status: 'dormant',
      // Per-pot event history: bounded ring of {day, kind, text}, capped at 60 entries.
      // Populated by advanceDay() for events a person at the bench could observe.
      // Phase 2 debrief screen reads this array directly.
      pot_events: [],
      // Moisture zone and signal string from the previous day's end state.
      // Seeded here so the first advanceDay call detects real transitions, not
      // a spurious "change" from undefined to the initial value.
      moisture_zone: 'ok',
      last_signal: 'MONITORING'
    };

    pkt.seed_remaining -= seedCount;
    state.score.seed_used += seedCount;
    recordTrial(state, state.pots[potId], pkt);

    state.log.push({ day: state.day, text: potId + ' sown: ' + seedCount + ' seeds from ' + packetId + ' in ' + getCompartmentLabel(compartment) + '. ' + media + ', ' + (light ? 'surface sow' : depth + 'mm depth') + '.' + (scarified ? ' (Scarified)' : '') });

    return {
      success: true,
      pot_id: potId,
      msg: 'Sown ' + seedCount + ' seeds in ' + potId + '\n' +
        'Seed Lot #' + pkt.taxon_id + ', replicate ' + repLabel(pkt.rep_counter) +
          ' (from ' + packetId + ')\n' +
        'Compartment: ' + getCompartmentLabel(compartment) + '\n' +
        'Media: ' + media + '\n' +
        'Depth: ' + (light ? 'surface (light exposed)' : depth + 'mm') + '\n' +
        'Treatment: ' + (scarified
          ? 'TREATED (drawn from the permeable pool)'
          : 'UNTREATED (no treated seed drawn)') + '\n' +
        'Treated seed left in ' + packetId + ': ' + pkt.scarified_count + '\n' +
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
    var currentMonth = dayToMonth(day, weatherSeed);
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

  // Classify pot moisture as 'dry', 'wet', or 'ok'.
  // Thresholds match the stress-death ranges in checkGermination.
  function potMoistureZone(moisture) {
    if (moisture < 20) return 'dry';
    if (moisture > 85) return 'wet';
    return 'ok';
  }

  // Append an event to a pot's bounded history (max 60 entries).
  function potEventPush(pot, evt) {
    if (!pot.pot_events) pot.pot_events = [];
    pot.pot_events.push(evt);
    if (pot.pot_events.length > 60) pot.pot_events.shift();
  }

  // --- Advance Day ---
  // Returns a flat array of {day, pot_id, kind, text} events across all days
  // advanced. pot_id is null for global events (season). Each event is also
  // pushed to state.log; pot-specific events additionally go to pot.pot_events.
  // Callers that only checked events.length still work: the shape is a superset
  // of the old {day, text} form.
  //
  // Observable event kinds (report what is visible at the bench only):
  //   germination, failure, strong_germination,
  //   moisture_stress, moisture_recovery, signal_change, season.
  // NEVER name dormancy class, chill units, MPD phase, scarification outcome,
  // or the next protocol step. Those leak hidden game information
  // (design invariants 3-5).
  function advanceDay(state, days) {
    days = days || 1;
    var allEvents = [];

    for (var d = 0; d < days; d++) {
      if (state.day >= ENGINE.MISSION_DAYS) break;
      state.day++;

      // Per-day event list: collected here so logging can write one "no changes"
      // entry on quiet days without tracking per-pot counters.
      var dayEvts = [];

      // Seasonal turn: read season from the record position, not elapsed day
      // count, so the display and the event agree on which season we are in.
      // First advance on a save initialises current_season without an event.
      var cal = ENGINE.dayToCalendar(state.day, state.weather_seed);
      var nowSeason = cal.season;
      if (!state.current_season) {
        state.current_season = nowSeason;
      } else if (nowSeason !== state.current_season) {
        state.current_season = nowSeason;
        dayEvts.push({ day: state.day, pot_id: null, kind: 'season',
          text: nowSeason + ' begins. Month strip advanced.' });
      }

      var potIds = Object.keys(state.pots);
      for (var i = 0; i < potIds.length; i++) {
        var pot = state.pots[potIds[i]];
        var prevGerm = pot.germinated_count;
        var prevStatus = pot.status;

        // Migration: per-pot observational fields introduced in Phase 1.
        // Defaults derived from current state prevent spurious transition events
        // on the first advance of an old save.
        if (!pot.pot_events) pot.pot_events = [];
        if (!pot.moisture_zone) pot.moisture_zone = potMoistureZone(pot.moisture);
        if (pot.last_signal === undefined) pot.last_signal = getSignal(pot);

        var prevZone = pot.moisture_zone;
        var prevSig  = pot.last_signal;

        checkGermination(pot, state.day, state.weather_seed, state);
        pot.day_last_checked = state.day;

        // Moisture zone transition. In simplified-watering mode moisture is
        // held at 55% and the zone never changes, so events only fire in real
        // watering mode.
        var nowZone = potMoistureZone(pot.moisture);
        pot.moisture_zone = nowZone;
        if (nowZone !== prevZone) {
          var mText;
          if (nowZone === 'dry') {
            mText = pot.id + ': Surface drying. Moisture critically low.';
          } else if (nowZone === 'wet') {
            mText = pot.id + ': Substrate saturated.';
          } else {
            mText = pot.id + ': Moisture returned to acceptable range.';
          }
          var mEvt = { day: state.day, pot_id: pot.id,
            kind: (nowZone !== 'ok') ? 'moisture_stress' : 'moisture_recovery',
            text: mText };
          dayEvts.push(mEvt);
          potEventPush(pot, mEvt);
        }

        // Signal string transition (the readout visible at the bench).
        var nowSig = getSignal(pot);
        pot.last_signal = nowSig;
        if (nowSig !== prevSig) {
          var sigEvt = { day: state.day, pot_id: pot.id, kind: 'signal_change',
            text: pot.id + ': Signal: ' + nowSig + '.' };
          dayEvts.push(sigEvt);
          potEventPush(pot, sigEvt);
        }

        if (pot.germinated_count > prevGerm) {
          if (!pot.first_germ_day) pot.first_germ_day = state.day;
          var ng = pot.germinated_count - prevGerm;
          state.score.germinations += ng;
          var gEvt = { day: state.day, pot_id: pot.id, kind: 'germination',
            text: pot.id + ': ' + ng + ' seed' + (ng > 1 ? 's' : '') + ' germinated. (' + pot.germinated_count + '/' + pot.seed_count + ' total)' };
          dayEvts.push(gEvt);
          potEventPush(pot, gEvt);
        }
        if (pot.status === 'failed' && prevStatus !== 'failed') {
          var fEvt = { day: state.day, pot_id: pot.id, kind: 'failure',
            text: pot.id + ': All seeds lost. Pot failed.' };
          dayEvts.push(fEvt);
          potEventPush(pot, fEvt);
        }
        if (pot.status === 'germinated' && prevStatus !== 'germinated') {
          var sgEvt = { day: state.day, pot_id: pot.id, kind: 'strong_germination',
            text: pot.id + ': Strong germination. Over 50% emerged.' };
          dayEvts.push(sgEvt);
          potEventPush(pot, sgEvt);
        }
      }

      // Write to state.log. Quiet days get one "no changes" entry.
      if (dayEvts.length === 0) {
        state.log.push({ day: state.day, text: 'Day advanced. No changes observed.' });
      } else {
        for (var le = 0; le < dayEvts.length; le++) {
          state.log.push({ day: dayEvts[le].day, text: dayEvts[le].text });
        }
      }

      for (var ae = 0; ae < dayEvts.length; ae++) {
        allEvents.push(dayEvts[ae]);
      }
    }
    return allEvents;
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
    if (!state.identified_taxa) state.identified_taxa = {};
    state.identified_taxa[pkt.taxon_id] = { correct: correct, guess: guessGenus };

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
      if (obj.viability_min !== undefined) obj.viability_min = parseFloat(obj.viability_min);
      if (obj.viability_max !== undefined) obj.viability_max = parseFloat(obj.viability_max);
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
    var cap = ENGINE.MAX_CONCURRENT_LOTS;
    if (lotsHeld(state) >= cap) {
      return { success: false, msg: 'Holding ' + cap + ' of ' + cap + ' lots. ' +
        'Return one to the Seed Locker before drawing another.' };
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
      viable_pct: drawViability(taxon, state.weather_seed),
      scarified_count: 0,
      morphology: generateMorphology(taxon.dormancy_class, taxon.family),
      identified: false
    };
    // Going back to the store for more of a lot does not unlearn what it is.
    // Without this, return-and-redraw would be an unlimited identification retry.
    var prior = (state.identified_taxa || {})[taxon.id];
    if (prior) {
      state.packets[pktId].identified = true;
      state.packets[pktId].id_correct = prior.correct;
    }
    state.assigned_taxa.push(taxon.id);
    state.log.push({ day: state.day, text: 'Checked out from Seed Locker: ' + pktId + ' (Seed Lot #' + taxon.id + ')' });
    return { success: true, packetId: pktId, seedCount: seedCount };
  }

  // --- Trials -----------------------------------------------------------
  // A trial is the durable record of one sowing: what was done, and what came
  // of it. Pots are transient -- discarding one frees the bench and erases it --
  // so the record has to live separately or nothing accumulates across a run.
  // Saves predating trials simply have none; tolerate that everywhere.
  function ensureTrials(state) {
    if (!state.trials) state.trials = {};
    if (!state.lot_notes) state.lot_notes = {};
    return state.trials;
  }

  // Outcome is read live from the pot while it exists, and frozen into the
  // trial when the pot is discarded. One source of truth at any moment.
  function trialOutcome(state, trial) {
    var pot = state.pots[trial.pot_id];
    if (!pot) return trial.outcome || null;
    var alive = pot.alive_count - pot.germinated_count - pot.dead_count;
    return {
      germinated: pot.germinated_count,
      dead: pot.dead_count,
      alive: Math.max(0, alive),
      seed_count: pot.seed_count,
      germ_pct: pot.seed_count > 0 ? Math.round(pot.germinated_count / pot.seed_count * 100) : 0,
      first_germ_day: pot.first_germ_day || null,
      days_to_first: pot.first_germ_day ? (pot.first_germ_day - pot.day_sown) : null,
      chill_days: pot.chill_days || 0,
      warm_days: pot.warm_days || 0,
      status: pot.status,
      live: true
    };
  }

  function recordTrial(state, pot, pkt) {
    ensureTrials(state);
    state.trials[pot.id] = {
      pot_id: pot.id,
      taxon_id: pot.taxon_id,
      packet_id: pot.packet_id,
      replicate: pot.replicate,
      sow_day: pot.day_sown,
      seed_count: pot.seed_count,
      scarified: pot.scarified,
      media: pot.media,
      depth: pot.depth,
      light: pot.light,
      // Placement history, because a pot that was moved to cold storage on day
      // 40 is a different treatment from one that sat on the bench all season.
      placements: [{ day: pot.day_sown, compartment: pot.compartment }],
      note: '',
      outcome: null,
      // Identity and requirements, sealed at sow time because the taxa array is
      // passed in per call and never stored in state: once the packet is
      // returned there is no other way back to the binomial. The mission-end
      // debrief runs long after packets are gone.
      //
      // NAMED `hidden` ON PURPOSE. Everything here is the answer the game is
      // asking the player for. It may only reach the UI through lotDebrief,
      // which checks the lot is closed first. Rendering any of it off a trial
      // row rebuilds the September leak shape: the data model was always
      // correct, the leak was always a helpful annotation on the view.
      hidden: {
        taxon: pkt.taxon,
        genus: pkt.genus,
        family: pkt.family,
        dormancy_class: pkt.dormancy_class,
        dormancy_level: pkt.dormancy_level || 'not specified',
        treatment: pkt.treatment,
        chill_days_req: pkt.chill_days_req || 0,
        warm_days_req: pkt.warm_days_req || 0,
        needs_scarification: pkt.needs_scarification === true
      }
    };
  }

  function setTrialNote(state, potId, note) {
    ensureTrials(state);
    var t = state.trials[potId];
    if (!t) return { success: false, msg: 'No trial recorded for ' + potId + '.' };
    t.note = String(note || '').slice(0, 500);
    return { success: true };
  }

  function setLotNote(state, taxonId, note) {
    ensureTrials(state);
    state.lot_notes[taxonId] = String(note || '').slice(0, 1000);
    return { success: true };
  }

  // Trials grouped by seed lot, replicates in order, outcomes resolved.
  function getTrialsByLot(state) {
    ensureTrials(state);
    var lots = {};
    Object.keys(state.trials).forEach(function(id) {
      var t = state.trials[id];
      var key = t.taxon_id;
      if (!lots[key]) lots[key] = { taxon_id: key, note: state.lot_notes[key] || '', trials: [] };
      var row = {};
      Object.keys(t).forEach(function(k) { row[k] = t[k]; });
      row.outcome = trialOutcome(state, t);
      row.discarded = !state.pots[t.pot_id];
      lots[key].trials.push(row);
    });
    Object.keys(lots).forEach(function(k) {
      lots[k].trials.sort(function(a, b) { return (a.replicate || 0) - (b.replicate || 0); });
    });
    return lots;
  }

  // Replicates read as A, B, C. Past 26 the raw number is clearer than AA.
  function repLabel(n) {
    if (!n || n < 1) return '?';
    return n <= 26 ? String.fromCharCode(64 + n) : String(n);
  }

  // --- Bench capacity -----------------------------------------------------
  // A pot occupies its slot until discarded, failed ones included: clearing the
  // bench is part of the work, and it is what makes discarding a spent trial a
  // real decision rather than tidying.
  function benchUsage(state) {
    var used = {};
    COMPARTMENTS.forEach(function(c) { used[c] = 0; });
    Object.keys(state.pots || {}).forEach(function(id) {
      var c = state.pots[id].compartment;
      if (used[c] !== undefined) used[c]++;
    });
    return used;
  }

  function benchCapacity(compartment) {
    var caps = ENGINE.BENCH_CAPACITY;
    return caps[compartment] === undefined ? 0 : caps[compartment];
  }

  function benchFree(state, compartment) {
    return benchCapacity(compartment) - benchUsage(state)[compartment];
  }

  function benchReport(state) {
    var used = benchUsage(state);
    return COMPARTMENTS.map(function(c) {
      return { compartment: c, label: getCompartmentLabel(c), used: used[c],
               capacity: benchCapacity(c), free: benchCapacity(c) - used[c] };
    });
  }

  function lotsHeld(state) {
    return Object.keys(state.packets || {}).length;
  }

  // --- Pot relocation ---
  // Moving between compartments is the physical act of stratification: the
  // simulator already assumes pots move through a warm -> cold -> post-chill
  // sequence, so this is free and instant to keep the two models in agreement.
  // Accumulated chill and warm units travel with the pot, as they would in life.
  function movePot(state, potId, compartment) {
    var pot = state.pots[potId];
    if (!pot) return { success: false, msg: 'Unknown pot.' };
    if (pot.status === 'failed') return { success: false, msg: pot.id + ' has failed. Nothing to move.' };
    if (COMPARTMENTS.indexOf(compartment) === -1) return { success: false, msg: 'Unknown compartment.' };
    if (pot.compartment === compartment) {
      return { success: false, msg: pot.id + ' is already in ' + getCompartmentLabel(compartment) + '.' };
    }
    if (benchFree(state, compartment) < 1) {
      return { success: false, msg: getCompartmentLabel(compartment) + ' is full (' +
        benchCapacity(compartment) + ' of ' + benchCapacity(compartment) + ' slots used).\n' +
        'Move or discard a pot there first.' };
    }
    var from = pot.compartment;
    pot.compartment = compartment;
    ensureTrials(state);
    var trial = state.trials[potId];
    if (trial) trial.placements.push({ day: state.day, compartment: compartment });
    state.log.push({ day: state.day, text: pot.id + ': relocated from ' + getCompartmentLabel(from) + ' to ' + getCompartmentLabel(compartment) + '.' });
    return {
      success: true,
      msg: pot.id + ' relocated.\n' +
        'From: ' + getCompartmentLabel(from) + '\n' +
        'To:   ' + getCompartmentLabel(compartment) + '\n\n' +
        'Accumulated chill (' + (pot.chill_days || 0) + 'd) and warm (' + (pot.warm_days || 0) + 'd) carry over.'
    };
  }

  // Discarding frees the bench. Any seed still alive and ungerminated is booked
  // as waste, so the efficiency score reflects the decision honestly.
  function discardPot(state, potId) {
    var pot = state.pots[potId];
    if (!pot) return { success: false, msg: 'Unknown pot.' };
    var living = Math.max(0, pot.alive_count - pot.germinated_count - pot.dead_count);
    state.score.seed_wasted += living;
    // Freeze the outcome before the pot goes, so the trial record survives it.
    ensureTrials(state);
    var trial = state.trials[potId];
    if (trial) {
      trial.outcome = trialOutcome(state, trial);
      trial.outcome.live = false;
      trial.outcome.discarded_day = state.day;
      // `delete state.pots[potId]` below takes pot.pot_events with it. The
      // debrief is the whole point of having kept that history, so copy it
      // across now or there is nothing left to read.
      trial.events = (pot.pot_events || []).slice();
      // Delivered chill and warm units are already in trial.outcome, and
      // movePot quotes them to the player on every relocation, so they are not
      // secret and are not duplicated here. `hidden` stays strictly the answer
      // key: identity, requirements, and whether the block actually lifted.
      //
      // MERGE, never assign. A bare `trial.hidden = {...}` would wipe the
      // binomial recordTrial sealed at sow time and leave the lot debrief with
      // a requirement and nothing to attach it to.
      if (!trial.hidden) trial.hidden = {};
      trial.hidden.dormancy_broken = pot.dormancy_broken === true;
      // Requirements normally arrive from recordTrial. Saves predating that
      // have none, so read them off the pot while it is still here: after the
      // delete below they are unrecoverable.
      if (trial.hidden.chill_days_req === undefined) {
        trial.hidden.chill_days_req = pot.chill_days_req || 0;
        trial.hidden.warm_days_req = pot.warm_days_req || 0;
        trial.hidden.needs_scarification = pot.needs_scarification === true;
      }
    }
    delete state.pots[potId];
    state.log.push({ day: state.day, text: pot.id + ': discarded. ' + pot.germinated_count + ' germinated, ' + living + ' viable seed discarded.' });
    return {
      success: true,
      discarded: living,
      msg: pot.id + ' discarded.\n' +
        'Germinated: ' + pot.germinated_count + '\n' +
        'Dead:       ' + pot.dead_count + '\n' +
        'Still viable and discarded: ' + living +
        (living > 0 ? '\n\nThose seeds are booked as waste.' : '')
    };
  }

  // Returning a lot frees a place at the store. Seed still in the packet goes
  // back; anything already sown keeps growing and its trial record is untouched.
  // Treated seed does not survive the return, which is why it is a real choice.
  function returnPacket(state, packetId) {
    var pkt = state.packets[packetId];
    if (!pkt) return { success: false, msg: 'Unknown packet.' };
    var returned = pkt.seed_remaining;
    var treatedLost = pkt.scarified_count || 0;
    var idx = state.assigned_taxa.indexOf(pkt.taxon_id);
    if (idx !== -1) state.assigned_taxa.splice(idx, 1);
    delete state.packets[packetId];
    state.log.push({ day: state.day, text: packetId + ' returned to the Seed Locker. ' +
      returned + ' seed back in store' + (treatedLost > 0 ? ', ' + treatedLost + ' treated seed lost' : '') + '.' });
    return {
      success: true, returned: returned, treated_lost: treatedLost,
      msg: packetId + ' returned.\n' +
        returned + ' seed back in the store.\n' +
        (treatedLost > 0 ? treatedLost + ' treated seed could not be returned and is lost.\n' : '') +
        'Holding ' + lotsHeld(state) + ' of ' + ENGINE.MAX_CONCURRENT_LOTS + ' lots.'
    };
  }

  // --- Debrief ------------------------------------------------------------
  // Two tiers, because a lot is sown as several replicates and they are
  // discarded one at a time. Revealing the requirement when the first pot goes
  // would hand the player the answer for every sibling still on the bench, and
  // split-lot trialling is the core teaching mechanic (invariant 10). So:
  //
  //   trialDebrief  fires on every discard. Observational only: what you did,
  //                 what you saw, what came of it. Every figure in it is one
  //                 the player could have written down standing at the bench.
  //   lotDebrief    the reveal. Earned by closing the LOT, not a pot: the
  //                 identification attempt is spent and no pots of that lot
  //                 are left. Mission end opens every lot.
  //
  // Invariants 1-5 live or die in these two functions. trialDebrief must never
  // name the taxon, the family, the class, a requirement, or a next step.

  // Replicate labels sort as letters, so compare the labels rather than the
  // raw counter: discarding B leaves A and C, and A then C is the order the
  // player's own notes are in.
  function sortByReplicate(a, b) {
    if (a.replicate === b.replicate) return 0;
    return a.replicate < b.replicate ? -1 : 1;
  }

  function trialDebrief(state, potId) {
    ensureTrials(state);
    var trial = state.trials[potId];
    if (!trial) return { success: false, msg: 'No trial recorded for ' + potId + '.' };

    var out = trial.outcome || trialOutcome(state, trial) || {};
    var closedDay = (out.discarded_day === undefined) ? state.day : out.discarded_day;

    // Other replicates of the same lot, as the player's own comparison. Their
    // treatment and result are things the player chose and can already see on
    // the bench; nothing here is new information.
    var siblings = [];
    Object.keys(state.trials).forEach(function(id) {
      if (id === potId) return;
      var t = state.trials[id];
      if (String(t.taxon_id) !== String(trial.taxon_id)) return;
      var o = t.outcome || trialOutcome(state, t) || {};
      var place = (t.placements && t.placements.length)
        ? getCompartmentLabel(t.placements[t.placements.length - 1].compartment) : null;
      siblings.push({
        pot_id: t.pot_id,
        replicate: repLabel(t.replicate),
        scarified: t.scarified === true,
        compartment: place,
        chill_days: o.chill_days || 0,
        germ_pct: (o.germ_pct === undefined) ? null : o.germ_pct,
        days_to_first: (o.days_to_first === undefined) ? null : o.days_to_first,
        still_running: !!o.live
      });
    });
    siblings.sort(sortByReplicate);

    return {
      success: true,
      tier: 'trial',
      pot_id: trial.pot_id,
      lot_label: 'Seed Lot #' + trial.taxon_id,
      taxon_id: trial.taxon_id,
      replicate: repLabel(trial.replicate),
      sow_day: trial.sow_day,
      closed_day: closedDay,
      days_held: closedDay - trial.sow_day,
      treatment: {
        seed_count: trial.seed_count,
        scarified: trial.scarified === true,
        media: trial.media,
        depth: trial.depth,
        light: trial.light
      },
      placements: (trial.placements || []).map(function(p) {
        return { day: p.day, compartment: getCompartmentLabel(p.compartment) };
      }),
      // Delivered units only. movePot already quotes these on every relocation.
      exposure: { chill_days: out.chill_days || 0, warm_days: out.warm_days || 0 },
      outcome: {
        germinated: out.germinated || 0,
        dead: out.dead || 0,
        still_viable: out.alive || 0,
        germ_pct: out.germ_pct || 0,
        days_to_first: (out.days_to_first === undefined) ? null : out.days_to_first
      },
      // Verbatim. Every one of these strings was already displayed live at the
      // bench on the day it fired, so replaying them discloses nothing new.
      timeline: (trial.events || []).slice(),
      siblings: siblings,
      note: trial.note || '',
      hypothesis: (state.lot_notes || {})[trial.taxon_id] || ''
    };
  }

  // Is the book closed on this lot? Both conditions, or the mission is over.
  // An unspent identification attempt is the whole reason to withhold: the
  // player can still be asked the question, so they must not be told.
  function lotClosed(state, taxonId) {
    if (state.day >= ENGINE.MISSION_DAYS) return { closed: true, reason: 'mission_end' };
    // taxon_id arrives as a CSV string in some paths and a number in others, so
    // every comparison in the debrief coerces both sides. A silent mismatch
    // here would report a lot as closed while its pots were still growing.
    var key = String(taxonId);
    var attempted = !!(state.identified_taxa || {})[key];
    if (!attempted) return { closed: false, reason: 'not_identified' };
    var potsLeft = Object.keys(state.pots || {}).filter(function(id) {
      return String(state.pots[id].taxon_id) === key;
    });
    if (potsLeft.length > 0) {
      return { closed: false, reason: 'pots_remain', pots: potsLeft };
    }
    return { closed: true, reason: 'lot_closed' };
  }

  // Where a single trial and the lot's actual requirement parted company.
  // Ordered by what forecloses the rest: an impermeable coat makes every later
  // step irrelevant, and chill cannot start counting until the warm phase is
  // finished, so report the earliest binding failure rather than all of them.
  function trialDivergence(trial) {
    var h = trial.hidden || {};
    var o = trial.outcome || {};
    var germ = o.germinated || 0;
    if (germ > 0) {
      return { day: o.first_germ_day || null, verdict: 'worked',
        text: 'This replicate worked. ' + germ + ' of ' + (o.seed_count || trial.seed_count) + ' germinated.' };
    }
    if (h.needs_scarification && trial.scarified !== true) {
      return { day: trial.sow_day, verdict: 'coat',
        text: 'Sown on day ' + trial.sow_day + ' without scarification. The coat stayed impermeable, so the seed never took up water and nothing that followed could reach the embryo.' };
    }
    if ((h.warm_days_req || 0) > 0 && (o.warm_days || 0) < h.warm_days_req) {
      return { day: null, verdict: 'warm',
        text: 'Warm phase incomplete: ' + (o.warm_days || 0) + ' of ' + h.warm_days_req +
              ' warm-days. Chill does not begin to count until it finishes, so the cold this pot did get was spent on nothing.' };
    }
    if ((h.chill_days_req || 0) > 0 && (o.chill_days || 0) < h.chill_days_req) {
      return { day: null, verdict: 'chill',
        text: 'Chill shortfall: ' + (o.chill_days || 0) + ' of ' + h.chill_days_req +
              ' chill-days accumulated. Closed ' + (h.chill_days_req - (o.chill_days || 0)) + ' short.' };
    }
    if (h.dormancy_broken) {
      return { day: null, verdict: 'other',
        text: 'Dormancy was broken and nothing came up. The block was elsewhere: temperature, moisture, or the seed itself.' };
    }
    return { day: null, verdict: 'unclear',
      text: 'No single requirement was obviously unmet. Worth comparing against the other replicates.' };
  }

  function lotDebrief(state, taxonId) {
    ensureTrials(state);
    taxonId = String(taxonId);
    var gate = lotClosed(state, taxonId);
    if (!gate.closed) {
      // Deliberately vague. Even the reason is phrased so it carries no
      // biology: "pots remain" says nothing about what they need.
      var msg = (gate.reason === 'not_identified')
        ? 'Seed Lot #' + taxonId + ' has not been identified yet. Make the determination first.'
        : 'Seed Lot #' + taxonId + ' still has ' + gate.pots.length + ' pot' +
          (gate.pots.length > 1 ? 's' : '') + ' on the bench. Close the lot to open its debrief.';
      return { success: false, available: false, reason: gate.reason, msg: msg };
    }

    var trials = [];
    Object.keys(state.trials).forEach(function(id) {
      if (String(state.trials[id].taxon_id) === taxonId) trials.push(state.trials[id]);
    });
    if (!trials.length) {
      return { success: false, available: false, reason: 'no_trials',
        msg: 'Nothing was ever sown from Seed Lot #' + taxonId + '.' };
    }

    // Identity comes off any trial: recordTrial sealed the same values on all
    // of them, and saves predating that seal have no identity to show.
    var h = null;
    for (var i = 0; i < trials.length; i++) {
      if (trials[i].hidden && trials[i].hidden.taxon) { h = trials[i].hidden; break; }
    }

    var idRec = (state.identified_taxa || {})[taxonId] || null;
    var cls = h ? h.dormancy_class : null;
    var clsLabel = (cls && DORMANCY[cls]) ? DORMANCY[cls].label : null;

    var rows = trials.map(function(t) {
      var o = t.outcome || trialOutcome(state, t) || {};
      return {
        pot_id: t.pot_id,
        replicate: repLabel(t.replicate),
        sow_day: t.sow_day,
        seed_count: t.seed_count,
        scarified: t.scarified === true,
        chill_days: o.chill_days || 0,
        warm_days: o.warm_days || 0,
        germinated: o.germinated || 0,
        germ_pct: o.germ_pct || 0,
        divergence: trialDivergence(t)
      };
    });
    rows.sort(sortByReplicate);

    var best = rows.reduce(function(a, r) { return r.germ_pct > a.germ_pct ? r : a; }, rows[0]);

    return {
      success: true,
      available: true,
      tier: 'lot',
      reason: gate.reason,
      taxon_id: taxonId,
      identification: idRec ? { guessed: idRec.guess, correct: !!idRec.correct } : null,
      // The reveal.
      answer: h ? {
        taxon: h.taxon,
        genus: h.genus,
        family: h.family,
        dormancy_class: cls,
        dormancy_class_label: clsLabel,
        dormancy_level: h.dormancy_level,
        treatment: h.treatment,
        chill_days_req: h.chill_days_req || 0,
        warm_days_req: h.warm_days_req || 0,
        needs_scarification: h.needs_scarification === true
      } : null,
      trials: rows,
      best_replicate: best ? best.replicate : null,
      hypothesis: (state.lot_notes || {})[taxonId] || ''
    };
  }

  // Lots with at least one trial, flagged by whether their debrief is open.
  // The notebook needs the locked ones listed too, or a player cannot tell a
  // lot they never sowed from one whose book is simply still open.
  function debriefIndex(state) {
    ensureTrials(state);
    var seen = {};
    Object.keys(state.trials).forEach(function(id) {
      var t = state.trials[id];
      if (!seen[t.taxon_id]) seen[t.taxon_id] = { taxon_id: t.taxon_id, trials: 0 };
      seen[t.taxon_id].trials++;
    });
    return Object.keys(seen).map(function(tid) {
      var gate = lotClosed(state, tid);
      return {
        taxon_id: tid,
        lot_label: 'Seed Lot #' + tid,
        trials: seen[tid].trials,
        available: gate.closed,
        reason: gate.reason
      };
    }).sort(function(a, b) { return parseInt(a.taxon_id) - parseInt(b.taxon_id); });
  }

  // --- Session ---
  function runSummary(state) {
    var potIds = Object.keys(state.pots);
    var totalGerm = 0, totalSown = 0;
    for (var i = 0; i < potIds.length; i++) {
      totalGerm += state.pots[potIds[i]].germinated_count;
      totalSown += state.pots[potIds[i]].seed_count;
    }
    var s = state.score;
    return {
      day: state.day,
      packets: Object.keys(state.packets).length,
      active_pots: potIds.length,
      seed_used: s.seed_used,
      seed_wasted: s.seed_wasted,
      germinations: s.germinations,
      identified: s.genus_correct,
      germination_rate: totalSown > 0 ? Math.round(totalGerm / totalSown * 100) : 0,
      seed_efficiency: s.seed_used > 0 ? Math.round(s.germinations / s.seed_used * 100) : 0
    };
  }

  function exportSave(state) {
    return JSON.stringify({
      format: 'radicle-save',
      version: 1,
      exported_at: new Date().toISOString(),
      summary: runSummary(state),
      game: state
    }, null, 2);
  }

  // Accepts either a wrapped export or a bare game object, so a save pasted
  // straight out of devtools still loads.
  function importSave(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return { success: false, msg: 'Not valid JSON. Is this a Radicle save file?' };
    }
    var g = (parsed && parsed.game) ? parsed.game : parsed;
    if (!validateGame(g)) {
      return { success: false, msg: 'That file is not a usable Radicle save. Expected day, packets, pots, score, assigned_taxa and log.' };
    }
    saveGame(g);
    return { success: true, game: g, msg: 'Save loaded. Day ' + g.day + ', ' + Object.keys(g.packets).length + ' packet(s), ' + Object.keys(g.pots).length + ' pot(s).' };
  }

  function resetGame() {
    var fresh = newGame();
    saveGame(fresh);
    return fresh;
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
    movePot: movePot,
    discardPot: discardPot,
    returnPacket: returnPacket,
    benchUsage: benchUsage,
    benchReport: benchReport,
    benchFree: benchFree,
    benchCapacity: benchCapacity,
    lotsHeld: lotsHeld,
    MAX_CONCURRENT_LOTS: ENGINE.MAX_CONCURRENT_LOTS,
    BENCH_CAPACITY: ENGINE.BENCH_CAPACITY,
    identifySpecimen: identifySpecimen,
    runSummary: runSummary,
    exportSave: exportSave,
    importSave: importSave,
    resetGame: resetGame,
    validateGame: validateGame,
    getSignal: getSignal,
    repLabel: repLabel,
    getTrialsByLot: getTrialsByLot,
    setTrialNote: setTrialNote,
    setLotNote: setLotNote,
    trialDebrief: trialDebrief,
    lotDebrief: lotDebrief,
    lotClosed: lotClosed,
    debriefIndex: debriefIndex,
    getCompartmentTemp: getCompartmentTemp,
    getEnvironment: getEnvironment,
    getEnvironmentEvent: getEnvironmentEvent,
    getCompartmentLabel: getCompartmentLabel,
    parseCSV: parseCSV,
    DORMANCY: DORMANCY,
    COMPARTMENTS: COMPARTMENTS,
    checkoutPacket: checkoutPacket,
    syncBench: syncBench
  };
})();

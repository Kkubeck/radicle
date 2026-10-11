// Node harness: per-taxon seed viability determinism, range coverage, and
// absence of Math.random() in the viability draw path.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
global.self = global;
global.window = global;

function load(f) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  (0, eval)(src);
}
load('climate-record.js');
load('dormancy-engine.js');
load('game-state.js');

const G = global.RadicleGame;
if (!G) throw new Error('RadicleGame did not load');

const taxa = G.parseCSV(fs.readFileSync(path.join(ROOT, 'data/taxa.csv'), 'utf8'));
console.log('taxa loaded:', taxa.length);
if (taxa.length !== 40) throw new Error('Expected 40 taxa, got ' + taxa.length);

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '  >> ' + detail : '')); }
}

// A fixed weather seed for reproducible assertions.
const SEED = 42000000;

// Helper: create a fresh state with a given seed and check out one taxon.
function singlePacket(taxon, weatherSeed) {
  const s = G.newGame();
  s.weather_seed = weatherSeed;
  G.checkoutPacket(s, taxon);
  return s.packets[Object.keys(s.packets)[0]];
}

// --- 1. CSV parsing: new columns present and numeric for all 40 taxa ----
console.log('\n[1] CSV column types and range validity (' + taxa.length + ' taxa)');
taxa.forEach(function(t) {
  check('taxon ' + t.id + ' viability_min is number',
        typeof t.viability_min === 'number', typeof t.viability_min);
  check('taxon ' + t.id + ' viability_max is number',
        typeof t.viability_max === 'number', typeof t.viability_max);
  check('taxon ' + t.id + ' range is valid (0 <= min < max <= 1)',
        t.viability_min >= 0 && t.viability_min < t.viability_max && t.viability_max <= 1,
        t.viability_min + ' , ' + t.viability_max);
});

// --- 2. Determinism: same seed + same taxon => identical viable_pct -----
console.log('\n[2] Determinism: same seed gives identical viable_pct (' + taxa.length + ' taxa)');
taxa.forEach(function(t) {
  const pA = singlePacket(t, SEED);
  const pB = singlePacket(t, SEED);
  check('taxon ' + t.id + ' (' + t.taxon + ') same seed => same viable_pct',
        pA.viable_pct === pB.viable_pct,
        pA.viable_pct + ' vs ' + pB.viable_pct);
});

// --- 3. Different seeds produce different viability --------------------
console.log('\n[3] Different seeds produce different viability');
let anyDiff = false;
taxa.forEach(function(t) {
  const pA = singlePacket(t, SEED);
  const pB = singlePacket(t, SEED + 1);
  if (pA.viable_pct !== pB.viable_pct) anyDiff = true;
});
check('different seeds produce different viable_pct for at least one taxon', anyDiff);

// --- 4. Every drawn value lands inside the taxon declared range --------
console.log('\n[4] All drawn values within declared [viability_min, viability_max] (' + taxa.length + ' taxa)');
taxa.forEach(function(t) {
  const pkt = singlePacket(t, SEED);
  check('taxon ' + t.id + ' (' + t.taxon + ') viable_pct in [' + t.viability_min + ', ' + t.viability_max + ']',
        pkt.viable_pct >= t.viability_min && pkt.viable_pct <= t.viability_max,
        pkt.viable_pct);
});

// --- 5. Acer and Tilia values are below the old 0.60 floor ------------
console.log('\n[5] Acer and Tilia viability reflects high empty-seed fraction');
['Acer', 'Tilia'].forEach(function(genus) {
  taxa.filter(function(t) { return t.genus === genus; }).forEach(function(t) {
    const pkt = singlePacket(t, SEED);
    check(genus + ' ' + t.taxon + ' viable_pct < 0.50 (teaching point: samaras/nutlets mostly empty)',
          pkt.viable_pct < 0.50, pkt.viable_pct);
  });
});

// --- 6. checkoutPacket and assignPackets produce identical result ------
// Both call drawViability with the same taxon and same weather_seed,
// so a packet created via checkoutPacket must match one via assignPackets.
console.log('\n[6] assignPackets viability matches checkoutPacket for same seed');
taxa.slice(0, 5).forEach(function(t) {
  const pCo = singlePacket(t, SEED);
  const sAp = G.newGame();
  sAp.weather_seed = SEED;
  G.assignPackets(sAp, [t], 1);
  const pAp = sAp.packets[Object.keys(sAp.packets)[0]];
  check('taxon ' + t.id + ' assignPackets viable_pct == checkoutPacket viable_pct',
        pAp && pCo && pAp.viable_pct === pCo.viable_pct,
        (pAp && pAp.viable_pct) + ' vs ' + pCo.viable_pct);
});

// --- 7. No Math.random() in the viable_pct assignment path (source check)
console.log('\n[7] No Math.random() in viable_pct assignment path');
const src = fs.readFileSync(path.join(ROOT, 'game-state.js'), 'utf8');
check('Math.random() not used for viable_pct assignment',
      !/viable_pct\s*:.*Math\.random/.test(src),
      'found Math.random() near viable_pct in game-state.js');

console.log('\nFINAL: ' + (fail === 0 ? 'ALL PASS' : fail + ' FAILED') + '  (' + pass + ' passed)');
process.exit(fail === 0 ? 0 : 1);

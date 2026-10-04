// Node harness for the Radicle debrief. Shims the browser globals the game
// modules expect, then drives a real game through sow -> grow -> discard and
// asserts both the gating and the absence of leaks.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// --- shims -------------------------------------------------------------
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
  // Modules are IIFEs assigning onto window/self; indirect eval runs them in
  // global scope so those assignments land where the next module looks.
  (0, eval)(src);
}
load('climate-record.js');
load('dormancy-engine.js');
load('game-state.js');

const G = global.RadicleGame;
if (!G) throw new Error('RadicleGame did not load');

// --- fixtures ----------------------------------------------------------
const taxa = G.parseCSV(fs.readFileSync(path.join(ROOT, 'data/taxa.csv'), 'utf8'));
console.log('taxa loaded:', taxa.length);

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '  >> ' + detail : '')); }
}

// Pick a PY lot: needs scarification, so sowing untreated has a clean, known
// divergence (the coat) that the debrief must name only after the lot closes.
const pyTaxon = taxa.find(t => String(t.needs_scarification) === 'TRUE');
if (!pyTaxon) throw new Error('no PY taxon in taxa.csv');
console.log('using taxon', pyTaxon.id, pyTaxon.taxon, pyTaxon.dormancy_class,
            'chill_req', pyTaxon.chill_days_req, 'warm_req', pyTaxon.warm_days_req);

const state = G.newGame();
G.assignPackets(state, [pyTaxon], 1);
const pktId = Object.keys(state.packets)[0];
const pkt = state.packets[pktId];
G.sortSeeds(state, pktId, 20, 0, 0);

// Two replicates, both unscarified, so the coat is the binding failure.
const sowA = G.sowSeeds(state, pktId, 10, 'fridge', 'peat', 5, false);
const sowB = G.sowSeeds(state, pktId, 10, 'outside', 'peat', 5, false);
check('two pots sown', sowA.success && sowB.success,
      JSON.stringify([sowA.msg, sowB.msg]));
const potIds = Object.keys(state.pots);
const potA = potIds[0], potB = potIds[1];

G.advanceDay(state, 200);
console.log('advanced to day', state.day, '| pots:', Object.keys(state.pots).length);

// --- 1. discard A, inspect the trial debrief ---------------------------
console.log('\n[1] trial debrief on discard');
const dA = G.discardPot(state, potA);
check('discard succeeded', dA.success, dA.msg);
const td = G.trialDebrief(state, potA);
check('trial debrief returns', td.success === true, JSON.stringify(td).slice(0, 200));
check('events survived the pot delete', Array.isArray(td.timeline),
      'timeline=' + JSON.stringify(td.timeline && td.timeline.length));
check('lot is labelled by number only', td.lot_label === 'Seed Lot #' + pyTaxon.id, td.lot_label);
check('sibling replicate is listed', td.siblings.length === 1,
      JSON.stringify(td.siblings));
console.log('    timeline entries:', td.timeline.length,
            '| exposure:', JSON.stringify(td.exposure),
            '| outcome:', JSON.stringify(td.outcome));

// --- 2. THE LEAK SCAN --------------------------------------------------
// Serialize the whole trial debrief and hunt for anything that discloses the
// answer. This is the check that the September leaks would have failed.
console.log('\n[2] leak scan over serialized trial debrief');
const blob = JSON.stringify(td);
const forbidden = [
  ['binomial', pyTaxon.taxon],
  ['genus', pyTaxon.genus],
  ['family', pyTaxon.family],
  ['treatment string', pyTaxon.treatment],
  ['dormancy level', pyTaxon.dormancy_level]
];
forbidden.forEach(([label, needle]) => {
  if (!needle || String(needle).length < 3) return;
  check('no ' + label + ' in trial debrief', blob.indexOf(String(needle)) === -1,
        'found "' + needle + '"');
});
// Class code needs word-boundary matching: "PD" appears inside "PY_PD".
check('no dormancy class code in trial debrief',
      !/"(PD|MD|MPD|PY|PY_PD)"/.test(blob) &&
      !/\b(Physiological Dormancy|Morphological Dormancy|Morphophysiological Dormancy|Physical Dormancy|Combinational Dormancy)\b/.test(blob),
      blob.match(/"(PD|MD|MPD|PY|PY_PD)"/) + '');
check('no requirement keys in trial debrief',
      blob.indexOf('chill_days_req') === -1 &&
      blob.indexOf('warm_days_req') === -1 &&
      blob.indexOf('needs_scarification') === -1,
      'a *_req key reached the trial tier');
check('no hidden block in trial debrief', blob.indexOf('"hidden"') === -1);

// --- 3. lot debrief gating --------------------------------------------
console.log('\n[3] lot debrief gating');
let ld = G.lotDebrief(state, pyTaxon.id);
check('blocked before identification', ld.available === false && ld.reason === 'not_identified',
      JSON.stringify(ld));
check('block message names no biology',
      ld.msg.indexOf(pyTaxon.taxon) === -1 && !/scarif|chill|dorman/i.test(ld.msg),
      ld.msg);

const idres = G.identifySpecimen(state, pktId, 'DefinitelyWrongGenus');
check('identification attempt spent', idres.success === true, JSON.stringify(idres));
ld = G.lotDebrief(state, pyTaxon.id);
check('still blocked while pot B is on the bench',
      ld.available === false && ld.reason === 'pots_remain', JSON.stringify(ld));

const idx = G.debriefIndex(state);
check('index lists the lot as locked', idx.length === 1 && idx[0].available === false,
      JSON.stringify(idx));

// --- 4. close the lot, get the reveal ----------------------------------
console.log('\n[4] reveal after the lot closes');
G.discardPot(state, potB);
ld = G.lotDebrief(state, pyTaxon.id);
check('available once no pots remain', ld.available === true && ld.reason === 'lot_closed',
      JSON.stringify(ld).slice(0, 200));
check('reveal names the taxon', ld.answer && ld.answer.taxon === pyTaxon.taxon,
      JSON.stringify(ld.answer));
check('reveal carries the class label',
      ld.answer && ld.answer.dormancy_class === pyTaxon.dormancy_class &&
      typeof ld.answer.dormancy_class_label === 'string',
      JSON.stringify(ld.answer && ld.answer.dormancy_class_label));
check('reveal reports the wrong guess honestly',
      ld.identification && ld.identification.correct === false &&
      ld.identification.guessed === 'DefinitelyWrongGenus',
      JSON.stringify(ld.identification));
check('both replicates in the reveal', ld.trials.length === 2, JSON.stringify(ld.trials.map(t => t.replicate)));
check('replicates ordered A then B',
      ld.trials[0].replicate === 'A' && ld.trials[1].replicate === 'B',
      JSON.stringify(ld.trials.map(t => t.replicate)));
check('divergence blames the coat',
      ld.trials.every(t => t.divergence.verdict === 'coat'),
      JSON.stringify(ld.trials.map(t => t.divergence)));
console.log('    divergence A:', ld.trials[0].divergence.text);

// --- 5. mission end opens an unidentified lot -------------------------
console.log('\n[5] mission end opens everything');
const s2 = G.newGame();
const pdTaxon = taxa.find(t => t.dormancy_class === 'PD' && parseInt(t.chill_days_req) > 60);
G.assignPackets(s2, [pdTaxon], 1);
const p2 = Object.keys(s2.packets)[0];
G.sortSeeds(s2, p2, 20, 0, 0);
G.sowSeeds(s2, p2, 10, 'warm_bench', 'peat', 5, false);
const pot2 = Object.keys(s2.pots)[0];
G.advanceDay(s2, 60);
let ld2 = G.lotDebrief(s2, pdTaxon.id);
check('locked mid-mission, never identified', ld2.available === false, JSON.stringify(ld2));
s2.day = global.DormancyEngine.MISSION_DAYS;
ld2 = G.lotDebrief(s2, pdTaxon.id);
check('open at mission end even unidentified',
      ld2.available === true && ld2.reason === 'mission_end', JSON.stringify(ld2).slice(0, 160));
check('mission-end reveal works on a LIVE pot (never discarded)',
      ld2.answer && ld2.answer.taxon === pdTaxon.taxon, JSON.stringify(ld2.answer));
check('live pot divergence computed',
      ld2.trials.length === 1 && typeof ld2.trials[0].divergence.text === 'string',
      JSON.stringify(ld2.trials[0] && ld2.trials[0].divergence));
console.log('    divergence:', ld2.trials[0].divergence.text);

// --- 6. old-save tolerance --------------------------------------------
console.log('\n[6] saves predating trials / hidden');
const s3 = G.newGame();
delete s3.trials;
delete s3.lot_notes;
check('trialDebrief on a missing trial fails cleanly',
      G.trialDebrief(s3, 'POT-999').success === false);
check('lotDebrief with no trials fails cleanly',
      G.lotDebrief(s3, '1').available === false);
check('debriefIndex on an empty save returns []',
      JSON.stringify(G.debriefIndex(s3)) === '[]');

// --- 7. VIEW-LAYER LEAK SCAN ------------------------------------------
// The data model was correct in all three September leaks; the leak was the
// view. So render the trial card and scan the actual HTML a player would see.
console.log('\n[7] view-layer leak scan over rendered HTML');
load('debrief-view.js');
const V = global.RadicleDebrief;
check('debrief-view loaded', !!V);

const html = V.renderTrial(td);
check('trial card renders non-trivial html', html.length > 300, 'len=' + html.length);
forbidden.forEach(([label, needle]) => {
  if (!needle || String(needle).length < 3) return;
  check('rendered trial card hides ' + label, html.indexOf(String(needle)) === -1,
        'found "' + needle + '"');
});
check('rendered trial card names no class',
      !/Physiological Dormancy|Morphological Dormancy|Morphophysiological|Physical Dormancy|Combinational/.test(html));
check('rendered trial card quotes no requirement',
      !/\d+\s*(chill-days|warm-days)\s*(required|needed|of)/.test(html) &&
      html.indexOf(String(pyTaxon.chill_days_req) + ' chill-days required') === -1);
check('rendered trial card states the silence explicitly',
      td.timeline.length > 0 || html.indexOf('No change was ever observed') !== -1);
check('rendered trial card says the determination is still open',
      html.indexOf('determination for this lot is still open') !== -1);

const lotHtml = V.renderLot(ld);
check('lot card reveals the binomial', lotHtml.indexOf(pyTaxon.taxon) !== -1);
check('lot card reveals the class label',
      lotHtml.indexOf(global.DormancyEngine.DORMANCY[pyTaxon.dormancy_class].label) !== -1);
const lockedHtml = V.renderLot(G.lotDebrief(state, '999'));
check('locked lot card reveals nothing',
      lockedHtml.indexOf('dbr-locked') !== -1 && lockedHtml.indexOf(pyTaxon.taxon) === -1);

console.log('\nFINAL: ' + (fail === 0 ? 'ALL PASS' : fail + ' FAILED') + '  (' + pass + ' passed)');
process.exit(fail === 0 ? 0 : 1);

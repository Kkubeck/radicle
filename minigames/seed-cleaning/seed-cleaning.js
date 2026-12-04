/* Radicle Seed Cleaning - offline ES2019, no dependencies.
 * Public API: window.RadicleSeedCleaning.mount(container, input, onComplete)
 *
 * Design: the physical half of seed cleaning is simulated, not asked about.
 * One particle engine, two force sources. A sieve separates on smallest
 * cross-section against an aperture. An air column separates on frontal area
 * over mass. Those are the two axes real cleaning uses, so the lesson is in
 * the physics rather than in a question: overblow and you lose good seed.
 *
 * The judgment half stays deliberately clicky. Deciding whether a unit is
 * sound is a judgment, so it is allowed to look like one. The game knows the
 * biological truth and never reveals or grades it.
 *
 * Host contract and pool names follow the earlier reference implementation so
 * this drops into the same call site.
 */
(function () {
  'use strict';

  var POOLS = ['main', 'fine', 'air', 'sound', 'questionable', 'chaff'];
  var BINS = ['sound', 'questionable', 'chaff'];
  var NAMES = {
    main: 'Working tray', fine: 'Sieve fines', air: 'Air catch',
    sound: 'Sound', questionable: 'Questionable', chaff: 'Chaff'
  };

  var MM = 3.0;          // pixels per millimetre
  var G = 760;           // gravity, px/s^2
  var AIR_K = 1200;     // calibrated: chaff clears low, empties mid, sound seed only if overblown
  var FIXED = 1 / 120;   // fixed simulation step; determinism requires it
  var MAX_CATCHUP = 0.25;

  // Density by internal condition. This is where the biology enters the
  // physics: an empty seed really is light, so an air column really does find
  // it. Noise is applied per unit so separation stays imperfect.
  var DENSITY = { sound: 1.00, empty: 0.26, immature: 0.55, chaff: 0.10, grit: 1.60 };

  // Fallback cross-section ranges in mm, used only when the host supplies no
  // morphology. The minigame must not invent biology it was not given.
  var WRAPPER_R = {
    winged: [2.6, 5.4], fleshy: [2.4, 4.2], hard: [1.6, 2.8],
    naked: [1.5, 2.7], chaff: [2.6, 5.2], grit: [0.7, 1.4]
  };

  function hash(str) {
    var h = 2166136261, i;
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function btn(label, cls, fn) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function pad(n) { return String(n).padStart(3, '0'); }

  function SeedBench(container, input, done) {
    if (!container || typeof container.appendChild !== 'function') {
      throw new Error('mount requires a DOM container');
    }
    if (!input || !Array.isArray(input.units) || !Number.isInteger(input.seed)) {
      throw new Error('Expected input.seed (integer) and input.units (array)');
    }
    if (input.units.length < 1 || input.units.length > 120) {
      throw new Error('Seed lot must contain 1-120 units');
    }

    this.host = container;
    this.input = input;
    this.done = typeof done === 'function' ? done : function () {};
    this.started = Date.now();
    this.dead = false;
    this.frameId = null;

    this.mode = 'sieve';
    this.aperture = 6.0;
    this.airflow = 0;
    this.trayVX = 0;
    this.dragging = false;
    this.lastX = 0;
    this.shakeGlow = 0;
    this.selected = null;
    this.simT = 0;
    this.acc = 0;

    // Work history. Reported to the host instead of a score.
    this.work = { shakeMs: 0, airMs: 0, peakAirflow: 0, apertures: [], lensed: {}, cut: {} };

    this.units = this.deriveUnits();
    this.build();
    this.loop();
  }

  /* Morphology comes from the host when present. Otherwise it is derived
   * deterministically from the seed so two players with the same lot get the
   * same lot, including the same awkward borderline units. */
  SeedBench.prototype.deriveUnits = function () {
    var self = this;
    return this.input.units.map(function (u, i) {
      var r = mulberry32(hash(String(self.input.seed) + ':' + (u.id || i)));
      var m = u.morphology || {};
      var wrapper = m.wrapper || u.wrapper || 'naked';
      var range = WRAPPER_R[wrapper] || WRAPPER_R.naked;
      var rMm = typeof m.radiusMm === 'number' ? m.radiusMm
              : (typeof m.widthMm === 'number' ? m.widthMm / 2
              : range[0] + r() * (range[1] - range[0]));

      var cond = u.internal && u.internal.condition ? u.internal.condition
               : (u.truth === 'chaff' ? 'chaff' : (u.truth === 'empty' ? 'empty' : 'sound'));
      var dens = DENSITY[cond] != null ? DENSITY[cond] : DENSITY.sound;
      // Per-unit noise keeps the separation honest. Some sound seed is light,
      // some empties are heavy, and no setting recovers the lot perfectly.
      dens *= 0.72 + r() * 0.56;

      var broad = (wrapper === 'winged' || wrapper === 'chaff');
      return {
        id: u.id || ('u' + pad(i)),
        src: u,
        wrapper: wrapper,
        broad: broad,
        rMm: rMm,
        r: rMm * MM,
        mass: Math.pow(rMm, 3) * dens,
        colour: u.colour || (cond === 'chaff' ? '#6f6350'
                : wrapper === 'winged' ? '#9a8a4e'
                : wrapper === 'fleshy' ? '#9c5f3c' : '#c9a227'),
        pool: 'main',
        x: 0, y: 0, vx: 0, vy: 0,
        settled: false,
        spin: r() * 6.283,
        wob: 0.5 + r()
      };
    });
  };

  SeedBench.prototype.build = function () {
    var self = this;
    this.host.innerHTML = '';
    var root = el('div', 'sc-root');
    this.root = root;

    var head = el('div', 'sc-head');
    head.appendChild(el('span', 'sc-title', 'Radicle / cleaning bench'));
    this.statusEl = el('span', 'sc-status', 'Working tray loaded. Shake the sieve, or switch to the air column.');
    head.appendChild(this.statusEl);
    root.appendChild(head);

    var body = el('div', 'sc-body');

    // Canvas bench
    var stage = el('div', 'sc-stage');
    this.cv = el('canvas', 'sc-canvas');
    this.cv.width = 560; this.cv.height = 400;
    this.cv.tabIndex = 0;
    this.cv.setAttribute('role', 'application');
    this.cv.setAttribute('aria-label',
      'Seed tray. Drag sideways or press left and right arrow keys to shake the sieve. ' +
      'Up and down arrows change airflow in air mode.');
    this.ctx = this.cv.getContext('2d');
    stage.appendChild(this.cv);
    this.kbdHint = el('p', 'sc-kbd-hint',
      'Drag the tray sideways to shake. Arrow keys work too: left and right shake, up and down set airflow.');
    stage.appendChild(this.kbdHint);
    body.appendChild(stage);

    // Controls
    var panel = el('div', 'sc-panel');

    var fsForce = el('fieldset', 'sc-fs');
    fsForce.appendChild(el('legend', null, 'Force source'));
    var modes = el('div', 'sc-modes');
    this.bSieve = btn('Sieve', 'sc-mode', function () { self.setMode('sieve'); });
    this.bAir = btn('Air column', 'sc-mode', function () { self.setMode('air'); });
    modes.appendChild(this.bSieve); modes.appendChild(this.bAir);
    fsForce.appendChild(modes);

    this.apLabel = el('label', null, 'Mesh aperture 6.0 mm');
    this.apLabel.htmlFor = 'sc-ap';
    this.ap = el('input'); this.ap.type = 'range'; this.ap.id = 'sc-ap';
    this.ap.min = '1.5'; this.ap.max = '14'; this.ap.step = '0.25'; this.ap.value = '6';
    this.ap.addEventListener('input', function () {
      self.aperture = parseFloat(self.ap.value);
      self.apLabel.textContent = 'Mesh aperture ' + self.aperture.toFixed(1) + ' mm';
      if (self.work.apertures.indexOf(self.aperture) < 0) self.work.apertures.push(self.aperture);
    });
    fsForce.appendChild(this.apLabel); fsForce.appendChild(this.ap);

    this.afLabel = el('label', null, 'Airflow 0');
    this.afLabel.htmlFor = 'sc-af';
    this.af = el('input'); this.af.type = 'range'; this.af.id = 'sc-af';
    this.af.min = '0'; this.af.max = '100'; this.af.step = '1'; this.af.value = '0';
    this.af.addEventListener('input', function () {
      self.airflow = parseFloat(self.af.value);
      self.afLabel.textContent = 'Airflow ' + self.airflow;
      self.work.peakAirflow = Math.max(self.work.peakAirflow, self.airflow);
    });
    fsForce.appendChild(this.afLabel); fsForce.appendChild(this.af);
    panel.appendChild(fsForce);

    // Fractions readout
    var fsFrac = el('fieldset', 'sc-fs');
    fsFrac.appendChild(el('legend', null, 'Fractions'));
    this.fracEl = el('div', 'sc-frac');
    fsFrac.appendChild(this.fracEl);
    panel.appendChild(fsFrac);

    // Judgment: move a physical fraction into a bin
    var fsJudge = el('fieldset', 'sc-fs');
    fsJudge.appendChild(el('legend', null, 'Assign fraction'));
    this.fromSel = el('select');
    ['main', 'fine', 'air'].forEach(function (p) {
      var o = el('option', null, NAMES[p]); o.value = p; self.fromSel.appendChild(o);
    });
    fsJudge.appendChild(this.fromSel);
    var binRow = el('div', 'sc-bin-row');
    BINS.forEach(function (b) {
      binRow.appendChild(btn(NAMES[b], 'sc-bin-btn sc-bin-' + b, function () { self.assign(self.fromSel.value, b); }));
    });
    fsJudge.appendChild(binRow);
    this.undoBtn = btn('Undo last assignment', 'sc-small', function () { self.undo(); });
    this.undoBtn.disabled = true;
    fsJudge.appendChild(this.undoBtn);
    panel.appendChild(fsJudge);

    // Inspection
    var fsInsp = el('fieldset', 'sc-fs');
    fsInsp.appendChild(el('legend', null, 'Inspect'));
    this.inspEl = el('div', 'sc-insp', 'Click a unit on the bench to inspect it.');
    fsInsp.appendChild(this.inspEl);
    var inspRow = el('div', 'sc-bin-row');
    this.lensBtn = btn('Hand lens', 'sc-small', function () { self.lens(); });
    this.cutBtn = btn('Cut test', 'sc-small', function () { self.cut(); });
    this.lensBtn.disabled = true; this.cutBtn.disabled = true;
    inspRow.appendChild(this.lensBtn); inspRow.appendChild(this.cutBtn);
    fsInsp.appendChild(inspRow);
    panel.appendChild(fsInsp);

    this.commitBtn = btn('Commit manifest', 'sc-commit', function () { self.commit(); });
    panel.appendChild(this.commitBtn);

    body.appendChild(panel);
    root.appendChild(body);
    this.host.appendChild(root);

    this.layout();
    this.bindInput();
    this.setMode('sieve');
    this.renderFractions();
  };

  SeedBench.prototype.layout = function () {
    var self = this, r = mulberry32(this.input.seed);
    this.W = this.cv.width; this.H = this.cv.height;
    this.meshY = Math.round(this.H * 0.56);
    this.wall = 14;
    this.units.forEach(function (p) {
      if (p.pool !== 'main') return;
      p.x = self.wall + p.r + r() * (self.W - 2 * self.wall - 2 * p.r);
      p.y = 30 + r() * (self.meshY - 76);
    });
  };

  SeedBench.prototype.bindInput = function () {
    var self = this;
    this.cv.addEventListener('pointerdown', function (e) {
      self.dragging = true; self.lastX = e.offsetX;
      self.cv.setPointerCapture(e.pointerId);
      self.pick(e.offsetX, e.offsetY);
    });
    this.cv.addEventListener('pointermove', function (e) {
      if (!self.dragging) return;
      self.trayVX += (e.offsetX - self.lastX) * 3.4;
      self.lastX = e.offsetX; self.shakeGlow = 1;
    });
    this.cv.addEventListener('pointerup', function () { self.dragging = false; });
    this.cv.addEventListener('keydown', function (e) {
      // Discrete-impulse shake. Not as good as dragging, and deliberately
      // present so the accessibility cost is judged rather than asserted.
      if (e.key === 'ArrowLeft') { self.trayVX -= 190; self.shakeGlow = 1; e.preventDefault(); }
      else if (e.key === 'ArrowRight') { self.trayVX += 190; self.shakeGlow = 1; e.preventDefault(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        var d = e.key === 'ArrowUp' ? 6 : -6;
        self.af.value = String(clamp(parseFloat(self.af.value) + d, 0, 100));
        self.af.dispatchEvent(new Event('input'));
        e.preventDefault();
      }
    });
  };

  SeedBench.prototype.setMode = function (m) {
    this.mode = m;
    this.bSieve.setAttribute('aria-pressed', String(m === 'sieve'));
    this.bAir.setAttribute('aria-pressed', String(m === 'air'));
    this.ap.disabled = (m === 'air');
    this.af.disabled = (m === 'sieve');
    if (m === 'air' && this.airflow === 0) {
      this.af.value = '34'; this.af.dispatchEvent(new Event('input'));
    }
    this.status(m === 'sieve'
      ? 'Sieve. Material passes only if its narrowest cross-section clears the aperture.'
      : 'Air column. Lift follows frontal area over mass, so the lightest material leaves first.');
  };

  SeedBench.prototype.status = function (t) { this.statusEl.textContent = t; };

  /* Advance the simulation by whole fixed steps. Exposed for tests so the
   * separation can be verified without depending on a real frame clock. */
  SeedBench.prototype.advance = function (seconds) {
    this.acc += Math.min(seconds, MAX_CATCHUP);
    var guard = 0;
    while (this.acc >= FIXED && guard++ < 600) { this.step(FIXED); this.acc -= FIXED; }
  };

  SeedBench.prototype.step = function (dt) {
    this.simT += dt;
    var i, p, floorY = this.H - this.wall;
    var shaking = Math.abs(this.trayVX) > 4;
    if (shaking) this.work.shakeMs += dt * 1000;
    if (this.mode === 'air' && this.airflow > 0) this.work.airMs += dt * 1000;

    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (BINS.indexOf(p.pool) >= 0 || p.pool === 'consumed') continue;

      p.vy += G * dt;

      if (this.mode === 'air' && this.airflow > 0 && p.pool === 'main') {
        // Frontal area over mass. The whole teaching point lives in this ratio.
        var lift = (this.airflow / 100) * AIR_K * (p.rMm * p.rMm) / p.mass;
        p.vy -= lift * dt;
        p.vx += Math.sin(p.spin + this.simT * 2.4) * 0.55 * lift * dt;
        p.spin += dt * p.wob;
      }

      if (shaking && p.pool === 'main') {
        p.vx += this.trayVX * 7.5 * dt;
        p.vy -= Math.abs(this.trayVX) * 2.3 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < this.wall + p.r) { p.x = this.wall + p.r; p.vx = -p.vx * 0.32; }
      if (p.x > this.W - this.wall - p.r) { p.x = this.W - this.wall - p.r; p.vx = -p.vx * 0.32; }

      // Carried out of the tray by the air column
      if (p.y < -20 && p.pool === 'main') { p.pool = 'air'; p.vy = 0; p.y = -40; continue; }

      if (p.pool === 'main' && p.y + p.r >= this.meshY) {
        if (this.mode === 'sieve' && p.rMm * 2 < this.aperture) {
          p.pool = 'fine';
        } else {
          p.y = this.meshY - p.r; p.vy = -p.vy * 0.17; p.vx *= 0.88;
        }
      }
      if (p.pool === 'fine' && p.y + p.r >= floorY) {
        p.y = floorY - p.r; p.vy = -p.vy * 0.14; p.vx *= 0.84;
      }
      p.vx *= 0.995;
    }

    // Pairwise separation so the lot behaves as a heap, not a cloud.
    var a, b, A, B, dx, dy, min, d, push, nx, ny, rv;
    for (a = 0; a < this.units.length; a++) {
      A = this.units[a];
      if (A.pool !== 'main' && A.pool !== 'fine') continue;
      for (b = a + 1; b < this.units.length; b++) {
        B = this.units[b];
        if (B.pool !== A.pool) continue;
        dx = B.x - A.x; dy = B.y - A.y; min = A.r + B.r;
        if (dx * dx + dy * dy < min * min) {
          d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          push = (min - d) / 2; nx = dx / d; ny = dy / d;
          A.x -= nx * push; A.y -= ny * push;
          B.x += nx * push; B.y += ny * push;
          rv = (B.vy - A.vy) * 0.14;
          A.vy += rv; B.vy -= rv;
        }
      }
    }

    this.trayVX *= 0.86;
    if (this.shakeGlow > 0) this.shakeGlow -= dt * 2.4;
  };

  SeedBench.prototype.draw = function () {
    var ctx = this.ctx, i, p;
    ctx.clearRect(0, 0, this.W, this.H);

    ctx.strokeStyle = '#4a4335'; ctx.lineWidth = 2;
    ctx.strokeRect(this.wall * 0.5, this.wall * 0.5, this.W - this.wall, this.H - this.wall);

    var gap = this.aperture * MM, bar = 2.2;
    ctx.strokeStyle = this.shakeGlow > 0 ? '#cdb878' : '#7a7158';
    ctx.lineWidth = bar;
    ctx.beginPath();
    for (var x = this.wall; x < this.W - this.wall; x += gap + bar) {
      ctx.moveTo(x, this.meshY); ctx.lineTo(Math.min(x + 1.3, this.W - this.wall), this.meshY);
    }
    ctx.stroke();
    ctx.strokeStyle = '#4a4335'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(this.wall, this.meshY); ctx.lineTo(this.W - this.wall, this.meshY); ctx.stroke();

    if (this.mode === 'air' && this.airflow > 0) {
      ctx.strokeStyle = 'rgba(201,184,120,' + (0.10 + this.airflow / 420) + ')';
      ctx.lineWidth = 1;
      for (i = 0; i < 9; i++) {
        var ax = this.wall + 16 + i * ((this.W - 2 * this.wall - 32) / 8);
        ctx.beginPath(); ctx.moveTo(ax, this.meshY - 6); ctx.lineTo(ax, 18); ctx.stroke();
      }
    }

    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (p.pool !== 'main' && p.pool !== 'fine') continue;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * (p.broad ? 0.46 : 0.82), p.broad ? p.spin : 0, 0, 6.283);
      ctx.fill();
      if (this.selected === p) {
        ctx.strokeStyle = '#e8dfc0'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3.5, 0, 6.283); ctx.stroke();
      }
      if (this.work.lensed[p.id]) {
        ctx.strokeStyle = 'rgba(143,160,122,0.75)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 1.6, 0, 6.283); ctx.stroke();
      }
    }

    ctx.fillStyle = '#7d7560'; ctx.font = '10px ui-monospace,monospace';
    ctx.fillText('WORKING TRAY', this.wall + 4, 14);
    ctx.fillText('SIEVE FINES', this.wall + 4, this.meshY + 14);
  };

  SeedBench.prototype.count = function (pool) {
    var n = 0;
    for (var i = 0; i < this.units.length; i++) if (this.units[i].pool === pool) n++;
    return n;
  };

  SeedBench.prototype.renderFractions = function () {
    var self = this, rows = '';
    POOLS.forEach(function (p) {
      rows += '<div class="sc-frac-row"><span>' + NAMES[p] + '</span><b>' + pad(self.count(p)) + '</b></div>';
    });
    var consumed = this.count('consumed');
    if (consumed) rows += '<div class="sc-frac-row sc-frac-consumed"><span>Consumed in testing</span><b>' + pad(consumed) + '</b></div>';
    this.fracEl.innerHTML = rows;
  };

  SeedBench.prototype.pick = function (mx, my) {
    var best = null, bestD = 1e9, i, p, d;
    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (p.pool !== 'main' && p.pool !== 'fine') continue;
      d = Math.pow(p.x - mx, 2) + Math.pow(p.y - my, 2);
      if (d < bestD && d < Math.pow(p.r + 5, 2)) { best = p; bestD = d; }
    }
    this.selected = best;
    this.lensBtn.disabled = !best;
    this.cutBtn.disabled = !best;
    this.inspEl.textContent = best
      ? best.id + ' / ' + best.wrapper + ' / narrowest ' + (best.rMm * 2).toFixed(1) + ' mm'
      : 'Click a unit on the bench to inspect it.';
  };

  // Non-destructive. Reports observable morphology only, never the truth.
  SeedBench.prototype.lens = function () {
    if (!this.selected) return;
    var p = this.selected;
    this.work.lensed[p.id] = (this.work.lensed[p.id] || 0) + 1;
    this.inspEl.textContent = p.id + ' / ' + p.wrapper + ' / narrowest ' +
      (p.rMm * 2).toFixed(1) + ' mm / surface examined. Appearance is a clue, not a verdict.';
    this.renderFractions();
  };

  // Destructive. The unit leaves the recoverable inventory and is reported
  // separately, which settles the disposition question the reference left open.
  SeedBench.prototype.cut = function () {
    if (!this.selected) return;
    var p = this.selected;
    this.work.cut[p.id] = true;
    p.pool = 'consumed';
    this.selected = null;
    this.lensBtn.disabled = true; this.cutBtn.disabled = true;
    this.inspEl.textContent = p.id + ' sectioned. Internal structure noted. This unit is consumed and cannot be sown.';
    this.renderFractions();
  };

  SeedBench.prototype.assign = function (from, bin) {
    var moved = [], i, p;
    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (p.pool === from) { p.pool = bin; moved.push(p); }
    }
    if (!moved.length) { this.status(NAMES[from] + ' is empty.'); return; }
    this.lastMove = { units: moved, from: from };
    this.undoBtn.disabled = false;
    this.status(pad(moved.length) + ' units moved from ' + NAMES[from] + ' to ' + NAMES[bin] + '. No grading applied.');
    this.renderFractions();
  };

  SeedBench.prototype.undo = function () {
    if (!this.lastMove) return;
    var mv = this.lastMove;
    mv.units.forEach(function (p) { p.pool = mv.from; });
    this.lastMove = null;
    this.undoBtn.disabled = true;
    this.status('Assignment reversed.');
    this.renderFractions();
  };

  SeedBench.prototype.commit = function () {
    var left = [], i, p;
    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (BINS.indexOf(p.pool) < 0 && p.pool !== 'consumed') left.push(p.id);
    }
    if (left.length) {
      this.status(pad(left.length) + ' units are still in a working fraction. Assign them before committing.');
      return;
    }
    var report = {
      unitType: this.input.unitType || 'undetermined',
      unitCategory: this.input.unitCategory || null,
      processing: { shakeMs: Math.round(this.work.shakeMs), airMs: Math.round(this.work.airMs),
                    peakAirflow: this.work.peakAirflow, aperturesTried: this.work.apertures.slice() },
      bins: { sound: [], questionable: [], chaff: [] },
      inspected: Object.keys(this.work.lensed),
      cut: Object.keys(this.work.cut),
      elapsedMs: Date.now() - this.started
    };
    for (i = 0; i < this.units.length; i++) {
      p = this.units[i];
      if (report.bins[p.pool]) report.bins[p.pool].push(p.id);
    }
    this.status('Manifest committed. Returned to the host without grading.');
    this.done(report);
  };

  SeedBench.prototype.loop = function () {
    var self = this, last = (window.performance || Date).now(), acc = 0;
    function frame(now) {
      if (self.dead) return;
      var t = typeof now === 'number' ? now : Date.now();
      var dt = (t - last) / 1000;
      last = t;
      self.advance(dt);
      self.draw();
      acc += dt;
      if (acc > 0.2) { self.renderFractions(); acc = 0; }
      self.frameId = window.requestAnimationFrame(frame);
    }
    this.frameId = window.requestAnimationFrame(frame);
  };

  SeedBench.prototype.destroy = function () {
    this.dead = true;
    if (this.frameId) window.cancelAnimationFrame(this.frameId);
    this.host.innerHTML = '';
  };

  window.RadicleSeedCleaning = {
    mount: function (container, input, onComplete) {
      // Subsequent mounts on the same container replace the previous one.
      if (container && container.__scBench) container.__scBench.destroy();
      var b = new SeedBench(container, input, onComplete);
      container.__scBench = b;
      return {
        destroy: function () { b.destroy(); container.__scBench = null; },
        advance: function (seconds) { b.advance(seconds); b.renderFractions(); }
      };
    }
  };
})();

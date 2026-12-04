/* Radicle Seed Cleaning • offline ES2019 • no dependencies
 * Public API: window.RadicleSeedCleaning.mount(container, input, onComplete)
 * The host supplies biology. This component records decisions, not correctness.
 */
(function () {
  'use strict';

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rand(seed, salt) {
    var t = ((seed >>> 0) ^ hash(String(salt))) + 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(label, className, fn) {
    var node = el('button', className, label);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  }
  function option(value, label) {
    var node = el('option', '', label);
    node.value = value;
    return node;
  }
  function fmt(n) { return String(n).padStart(3, '0'); }

  var POOLS = ['main', 'fine', 'air', 'sound', 'questionable', 'chaff'];
  var BINS = ['sound', 'questionable', 'chaff'];
  var NAMES = { main: 'Working tray', fine: 'Sieve fines', air: 'Air catch', sound: 'Sound', questionable: 'Questionable', chaff: 'Chaff' };
  var TYPES = ['undetermined', 'samara', 'achene', 'nutlet', 'drupe', 'berry', 'capsule', 'pod', 'cone scale', 'naked seed'];
  var ACTIONS = ['none', 'de-wing', 'depulp', 'crack'];
  var W = 860, H = 342;

  function SeedBench(container, input, done) {
    if (!container || typeof container.appendChild !== 'function') throw new Error('mount requires a DOM container');
    if (!input || !Array.isArray(input.units) || !Number.isInteger(input.seed)) throw new Error('Expected input.seed (integer) and input.units (array)');
    if (input.units.length < 1 || input.units.length > 120) throw new Error('Seed lot must contain 1–120 units');
    this.host = container;
    this.input = input;
    this.done = typeof done === 'function' ? done : function () {};
    this.seed = input.seed;
    this.started = Date.now();
    this.dead = false;
    this.frameId = null;
    this.resizeWatch = null;
    this.identified = 'undetermined';
    this.category = 'unexamined';
    this.mode = 'hand';
    this.view = 'main';
    this.mesh = 3.4;
    this.fan = 45;
    this.prep = 'none';
    this.events = [];
    this.inspected = new Set();
    this.cut = new Set();
    this.history = [];
    this.moveCount = 0;
    this.actionSerial = 0;
    this.active = null;
    this.drag = null;
    this.effects = [];
    this.motion = 0;
    this.zoomed = false;
    this.lastFocus = null;
    this.all = [];
    var used = new Set();
    for (var i = 0; i < input.units.length; i++) {
      var src = input.units[i];
      if (!src || typeof src.id !== 'string' || !src.id || used.has(src.id)) throw new Error('Unit IDs must be distinct nonempty strings');
      if (['sound', 'empty', 'rotted'].indexOf(src.truth) < 0) throw new Error('Each unit requires truth: sound, empty or rotted');
      used.add(src.id);
      var m = src.morphology || {};
      var wrapper = ['winged', 'fleshy', 'hard', 'naked'].indexOf(m.wrapper) >= 0 ? m.wrapper : 'naked';
      var variant = rand(this.seed, src.id + ':shape');
      var size = Number.isFinite(m.sizeMm) ? m.sizeMm : (wrapper === 'winged' ? 4.2 : wrapper === 'fleshy' ? 5.2 : wrapper === 'hard' ? 4.1 : 2.7) + (variant - .5) * 2.0;
      var mass = Number.isFinite(m.massMg) ? m.massMg : (wrapper === 'winged' ? 3.1 : wrapper === 'fleshy' ? 9.0 : wrapper === 'hard' ? 7.2 : 3.6) * (.7 + variant * .6);
      var drag = Number.isFinite(m.dragFactor) ? m.dragFactor : (wrapper === 'winged' ? 1.9 : wrapper === 'fleshy' ? .52 : wrapper === 'hard' ? .43 : .84);
      this.all.push({
        id: src.id, source: src, wrapper: wrapper, size: clamp(size, .3, 12), mass: clamp(mass, .2, 50), dragFactor: clamp(drag, .1, 5),
        pool: 'main', opened: !src.opaque, cut: false, selected: false,
        x: 60 + rand(this.seed, src.id + ':x') * (W - 120),
        y: 64 + rand(this.seed, src.id + ':y') * (H - 125),
        vx: 0, vy: 0, angle: rand(this.seed, src.id + ':angle') * Math.PI * 2,
        hue: rand(this.seed, src.id + ':hue'),
        image: null
      });
    }
    this.imageLoads();
    this.render();
  }

  SeedBench.prototype.imageLoads = function () {
    var images = this.input.images || {};
    this.all.forEach(function (u) {
      var src = images[u.id];
      // Restrict sources to inline raster data; never make a network request.
      if (typeof src !== 'string' || !/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(src)) return;
      var img = new Image();
      img.onload = function () { u.image = img; };
      img.src = src;
    });
  };

  SeedBench.prototype.log = function (action, details) {
    this.events.push(Object.assign({ action: action, atMs: Date.now() - this.started }, details || {}));
    this.refresh();
  };
  SeedBench.prototype.snapshot = function () {
    this.history.push(this.all.map(function (u) { return { id: u.id, pool: u.pool, opened: u.opened, x: u.x, y: u.y }; }));
    if (this.history.length > 24) this.history.shift();
  };
  SeedBench.prototype.undo = function () {
    var previous = this.history.pop();
    if (!previous) return;
    var byId = new Map(previous.map(function (v) { return [v.id, v]; }));
    this.all.forEach(function (u) {
      var old = byId.get(u.id);
      if (old) { u.pool = old.pool; u.opened = old.opened; u.x = old.x; u.y = old.y; u.selected = false; }
    });
    this.active = null;
    this.log('undo', {});
    this.status('Previous movement or processing step reversed. Cut tests remain recorded.');
  };
  SeedBench.prototype.count = function (pool) { return this.all.filter(function (u) { return u.pool === pool; }).length; };
  SeedBench.prototype.visible = function () { var view = this.view; return this.all.filter(function (u) { return u.pool === view; }); };
  SeedBench.prototype.selected = function () { return this.visible().filter(function (u) { return u.selected; }); };
  SeedBench.prototype.status = function (message) { if (this.live) this.live.textContent = message; };

  SeedBench.prototype.render = function () {
    var self = this;
    this.host.replaceChildren();
    var root = el('section', 'rsc-app');
    this.root = root;
    this.host.appendChild(root);

    var mast = el('header', 'rsc-mast');
    var identity = el('div', 'rsc-identity');
    identity.append(el('div', 'rsc-eyebrow', 'R A D I C L E   /   PROPAGATION MODULE'), el('h1', 'rsc-heading', 'SEED CLEANING'), el('p', 'rsc-subheading', 'A working station on the greenhouse deck.'));
    mast.append(identity);
    var total = el('div', 'rsc-total');
    total.append(el('span', '', 'SPECIMENS RECEIVED'), el('strong', '', String(this.all.length).padStart(3, '0')));
    mast.append(total);
    root.append(mast);

    var step = el('div', 'rsc-strip');
    step.append(el('span', 'rsc-signal', '●'), el('span', '', 'STATION 03 / LOT PREPARATION'), el('span', 'rsc-strip-note', 'LOCAL • OFFLINE • NO AUTOMATIC GRADING'));
    root.append(step);

    var intro = el('section', 'rsc-intro rsc-panel');
    this.intro = intro;
    var introCopy = el('div', 'rsc-intro-copy');
    introCopy.append(el('div', 'rsc-eyebrow', 'INCOMING MATERIAL'), el('h2', '', 'Open the packet'), el('p', '', 'Look at what you have before selecting a cleaning technique. Some lots need no processing at all.'));
    var open = button('Open seed packet  →', 'rsc-primary', function () { intro.hidden = true; work.hidden = false; self.log('open-packet', { units: self.all.length }); self.status('Packet opened. Examine the lot and choose a tool if needed.'); self.canvas.focus(); });
    introCopy.append(open);
    intro.append(introCopy);
    var packet = el('div', 'rsc-packet');
    packet.append(el('div', 'rsc-packet-band', 'RADICLE  /  BIOLOGICAL MATERIAL'), el('div', 'rsc-packet-icon', '✳'), el('div', 'rsc-packet-stamp', 'LOT  ·  ' + fmt(this.all.length)));
    intro.append(packet);
    root.append(intro);

    var work = el('div', 'rsc-work');
    work.hidden = true;
    this.work = work;
    root.append(work);

    var classify = el('section', 'rsc-panel rsc-identify');
    var classifyHeader = el('div', 'rsc-section-head');
    classifyHeader.append(el('div', '', '01  /  INITIAL EXAMINATION'), el('span', '', 'Optional • revise any time'));
    classify.append(classifyHeader);
    var classifyRow = el('div', 'rsc-classify-row');
    var categories = el('div', 'rsc-categories');
    [['fruit', 'Fruit'], ['seed', 'Seed'], ['accessory', 'Accessory-bearing'], ['undetermined', 'Unsure']].forEach(function (entry) {
      var node = button(entry[1], 'rsc-chip', function () {
        self.category = entry[0];
        Array.from(categories.children).forEach(function (b) { b.setAttribute('aria-pressed', b === node ? 'true' : 'false'); });
        self.log('identify-category', { choice: entry[0] });
      });
      node.setAttribute('aria-pressed', 'false');
      categories.append(node);
    });
    var detailWrap = el('label', 'rsc-detail-label', 'Dispersal unit');
    var detail = el('select', 'rsc-select');
    TYPES.forEach(function (t) { detail.append(option(t, t === 'undetermined' ? 'Not determined' : t)); });
    detail.addEventListener('change', function () { self.identified = detail.value; self.log('identify-type', { choice: detail.value }); });
    detailWrap.append(detail);
    classifyRow.append(categories, detailWrap);
    classify.append(classifyRow);
    work.append(classify);

    var tools = el('section', 'rsc-panel rsc-tools');
    var toolHeader = el('div', 'rsc-section-head');
    toolHeader.append(el('div', '', '02  /  WORKING TOOLS'), el('span', '', 'Choose any • or none'));
    tools.append(toolHeader);
    var modes = el('div', 'rsc-modes');
    [['hand', '✦', 'Pick & sort'], ['sieve', '▦', 'Sieve'], ['air', '≋', 'Airflow']].forEach(function (entry) {
      var node = button(entry[1] + '  ' + entry[2], 'rsc-mode', function () { self.setMode(entry[0]); });
      node.dataset.mode = entry[0];
      node.setAttribute('aria-pressed', entry[0] === 'hand' ? 'true' : 'false');
      modes.append(node);
    });
    this.modes = modes;
    tools.append(modes);

    var control = el('div', 'rsc-control');
    this.control = control;
    tools.append(control);
    work.append(tools);

    var benchPanel = el('section', 'rsc-panel rsc-bench');
    var benchHead = el('div', 'rsc-section-head');
    benchHead.append(el('div', '', '03  /  WORK SURFACE'), el('span', 'rsc-small', 'Tap / drag specimens • keyboard controls below'));
    benchPanel.append(benchHead);

    var fractionBar = el('div', 'rsc-fractions');
    POOLS.forEach(function (pool) {
      var node = button(NAMES[pool], 'rsc-fraction', function () { self.changeView(pool); });
      node.dataset.pool = pool;
      fractionBar.append(node);
    });
    this.fractionBar = fractionBar;
    benchPanel.append(fractionBar);

    var canvasShell = el('div', 'rsc-canvas-shell');
    var canvas = el('canvas', 'rsc-canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Seed cleaning work surface. Arrow keys cycle through specimens. Space selects. I inspects, X cuts, and keys 1, 2, 3 move selected specimens to bins.');
    canvas.tabIndex = 0;
    this.canvas = canvas;
    canvasShell.append(canvas);
    benchPanel.append(canvasShell);
    var viewControls = el('div', 'rsc-view-controls');
    var zoomBtn = button('⊕ Enlarge tray', 'rsc-secondary rsc-mini', function () {
      self.zoomed = !self.zoomed;
      canvasShell.classList.toggle('rsc-zoomed', self.zoomed);
      zoomBtn.textContent = self.zoomed ? '⊖ Fit whole tray' : '⊕ Enlarge tray';
      canvasShell.scrollLeft = 0;
      self.resize();
      self.status(self.zoomed ? 'Tray enlarged. Use View left and View right to pan.' : 'Showing the whole tray.');
    });
    viewControls.append(zoomBtn,
      button('← View left', 'rsc-secondary rsc-mini', function () { canvasShell.scrollBy({ left: -220, behavior: 'smooth' }); }),
      button('View right →', 'rsc-secondary rsc-mini', function () { canvasShell.scrollBy({ left: 220, behavior: 'smooth' }); }));
    benchPanel.append(viewControls);

    var caption = el('div', 'rsc-bench-caption');
    var hint = el('span', 'rsc-hint');
    this.hint = hint;
    caption.append(hint, el('span', 'rsc-bench-scale', 'SPECIMENS NOT TO SCALE'));
    benchPanel.append(caption);

    var accessibility = el('div', 'rsc-pick-row');
    var pickerLabel = el('label', 'rsc-picker-label', 'Navigate specimens');
    var picker = el('select', 'rsc-select rsc-picker');
    picker.setAttribute('aria-label', 'Choose specimen in current tray');
    picker.addEventListener('change', function () {
      self.setActive(picker.value);
      self.status('Specimen ' + picker.value + ' selected for examination.');
    });
    this.picker = picker;
    pickerLabel.append(picker);
    accessibility.append(pickerLabel);
    accessibility.append(button('← Previous', 'rsc-secondary rsc-mini', function () { self.cycle(-1); }), button('Next →', 'rsc-secondary rsc-mini', function () { self.cycle(1); }));
    benchPanel.append(accessibility);
    work.append(benchPanel);

    var workBottom = el('div', 'rsc-bottom');
    var specimen = el('section', 'rsc-panel rsc-specimen');
    specimen.append(el('div', 'rsc-section-head', '04  /  INSPECT & PREPARE'));
    var specimenContents = el('div', 'rsc-specimen-content');
    this.specimenContents = specimenContents;
    specimen.append(specimenContents);
    var prep = el('div', 'rsc-prep');
    var prepLabel = el('label', '', 'Remove covering (if needed)');
    var prepSelect = el('select', 'rsc-select');
    ACTIONS.forEach(function (t) { prepSelect.append(option(t, t === 'none' ? 'No processing' : t)); });
    prepSelect.addEventListener('change', function () { self.prep = prepSelect.value; });
    prepLabel.append(prepSelect);
    prep.append(prepLabel);
    prep.append(button('Apply to selection', 'rsc-secondary', function () { self.applyPrep(); }));
    specimen.append(prep);
    workBottom.append(specimen);

    var sort = el('section', 'rsc-panel rsc-sort');
    sort.append(el('div', 'rsc-section-head', '05  /  TRANSFER TO BINS'));
    var binButtons = el('div', 'rsc-bins');
    [['sound', 'SOUND'], ['questionable', 'QUESTIONABLE'], ['chaff', 'CHAFF']].forEach(function (pair, index) {
      var pool = pair[0];
      var node = button('', 'rsc-bin rsc-bin-' + pool, function () { self.transferSelected(pool); });
      node.dataset.bin = pool;
      node.append(el('span', 'rsc-bin-number', '0' + (index + 1)), el('strong', '', pair[1]), el('span', 'rsc-bin-count', '0'));
      binButtons.append(node);
    });
    this.binButtons = binButtons;
    sort.append(binButtons);
    var sweep = el('div', 'rsc-sweep');
    var sweepLabel = el('label', '', 'Move all in visible tray to');
    var sweepSelect = el('select', 'rsc-select');
    BINS.forEach(function (b) { sweepSelect.append(option(b, NAMES[b])); });
    sweepLabel.append(sweepSelect);
    sweep.append(sweepLabel, button('Sweep tray →', 'rsc-secondary', function () { self.sweep(sweepSelect.value); }));
    sort.append(sweep);
    sort.append(el('p', 'rsc-fineprint', 'Each unit is classified by you, not by the machine. Open a bin above to reconsider its contents.'));
    workBottom.append(sort);
    work.append(workBottom);

    var footer = el('footer', 'rsc-footer');
    var actions = el('div', 'rsc-footer-actions');
    this.undoBtn = button('↶ Undo movement', 'rsc-secondary', function () { self.undo(); });
    actions.append(this.undoBtn, button('Clear selection', 'rsc-secondary', function () { self.clearSelection(); }));
    var commit = button('Commit cleaning log →', 'rsc-primary', function () { self.commit(); });
    this.commitBtn = commit;
    footer.append(actions, commit);
    work.append(footer);
    var live = el('p', 'rsc-live');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    this.live = live;
    work.append(live);

    this.attachCanvas();
    if (typeof ResizeObserver === 'function') {
      this.resizeWatch = new ResizeObserver(function () { self.resize(); });
      this.resizeWatch.observe(canvas);
    }
    this.resize();
    this.setMode('hand');
    this.refresh();
    this.frame();
  };

  SeedBench.prototype.setMode = function (mode) {
    var self = this;
    this.mode = mode;
    Array.from(this.modes.children).forEach(function (node) { node.setAttribute('aria-pressed', String(node.dataset.mode === mode)); });
    this.control.replaceChildren();
    if (mode === 'sieve') {
      var label = el('label', 'rsc-slider-label');
      label.append(el('span', '', 'Mesh opening'), el('strong', '', this.mesh.toFixed(1) + ' mm'));
      var input = el('input', 'rsc-slider');
      input.type = 'range'; input.min = '.5'; input.max = '7.5'; input.step = '.1'; input.value = String(this.mesh);
      input.setAttribute('aria-label', 'Sieve opening, millimetres');
      input.addEventListener('input', function () { self.mesh = Number(input.value); label.querySelector('strong').textContent = self.mesh.toFixed(1) + ' mm'; });
      var note = el('span', 'rsc-tool-help', 'Drag the tray side-to-side, or use Shake. Small particles can pass into the fines fraction.');
      this.control.append(label, input, button('↔ Shake tray', 'rsc-tool-action', function () { self.shake(1); }), note);
    } else if (mode === 'air') {
      var airLabel = el('label', 'rsc-slider-label');
      airLabel.append(el('span', '', 'Airflow'), el('strong', '', this.fan + '%'));
      var strength = el('input', 'rsc-slider');
      strength.type = 'range'; strength.min = '0'; strength.max = '100'; strength.step = '5'; strength.value = String(this.fan);
      strength.setAttribute('aria-label', 'Fan strength in percent');
      strength.addEventListener('input', function () { self.fan = Number(strength.value); airLabel.querySelector('strong').textContent = self.fan + '%'; });
      this.control.append(airLabel, strength, button('≋ Air pulse', 'rsc-tool-action', function () { self.blow(); }), el('span', 'rsc-tool-help', 'Swipe across the tray or send an air pulse. Mobile material goes into the air catch.'));
    } else {
      this.control.append(el('p', 'rsc-tool-help', 'Tap a specimen to select it. Drag a brush stroke across several. Drag a selected specimen onto a bin, or use the bin buttons.'));
    }
    this.updateHint();
  };
  SeedBench.prototype.changeView = function (pool) {
    if (!NAMES[pool]) return;
    this.view = pool; this.active = null;
    this.all.forEach(function (u) { u.selected = false; });
    this.refresh();
    this.status('Viewing ' + NAMES[pool] + '. ' + this.count(pool) + ' units.');
  };
  SeedBench.prototype.updateHint = function () {
    var hint = this.mode === 'sieve' ? 'SIEVE / SHAKE THE WORKING TRAY' : this.mode === 'air' ? 'AIRFLOW / SWIPE TO SEND A PULSE' : 'HAND / TAP TO SELECT • DRAG TO BRUSH';
    this.hint.textContent = hint;
  };
  SeedBench.prototype.refresh = function () {
    if (this.dead || !this.work) return;
    var self = this;
    Array.from(this.fractionBar.children).forEach(function (node) {
      var pool = node.dataset.pool;
      node.textContent = NAMES[pool] + '  ' + self.count(pool);
      node.setAttribute('aria-pressed', String(self.view === pool));
    });
    Array.from(this.binButtons.children).forEach(function (node) { node.querySelector('.rsc-bin-count').textContent = String(self.count(node.dataset.bin)); });
    this.commitBtn.disabled = this.all.some(function (u) { return BINS.indexOf(u.pool) < 0; });
    this.commitBtn.title = this.commitBtn.disabled ? 'Place every unit in one of the three bins before committing' : '';
    this.undoBtn.disabled = !this.history.length;
    var visible = this.visible();
    var currently = this.active;
    this.picker.replaceChildren(option('', 'Choose unit (' + visible.length + ')'));
    visible.forEach(function (u) { self.picker.append(option(u.id, u.id + (u.cut ? ' • cut' : ''))); });
    if (currently && visible.some(function (u) { return u.id === currently; })) this.picker.value = currently;
    this.renderSpecimen();
  };
  SeedBench.prototype.renderSpecimen = function () {
    var self = this;
    this.specimenContents.replaceChildren();
    var chosen = this.selected();
    var focus = this.all.find(function (u) { return u.id === self.active && u.pool === self.view; });
    var node = el('div', 'rsc-inspection');
    if (focus) {
      var summary = el('div', 'rsc-specimen-meta');
      summary.append(el('strong', '', focus.id), el('span', '', focus.opened ? 'Covering removed / surface visible' : 'Outer covering present'));
      if (focus.cut) summary.append(el('span', 'rsc-warning', 'Cut specimen • consumed'));
      node.append(summary);
      var fig = el('canvas', 'rsc-magnified');
      fig.width = 128; fig.height = 100;
      var context = fig.getContext('2d');
      this.paintUnit(context, focus, 65, 49, 3.25, true);
      node.append(fig);
    } else {
      node.append(el('div', 'rsc-empty-inspection', 'Select a specimen to bring it to the lens.'));
    }
    this.specimenContents.append(node);
    var selectedCount = el('div', 'rsc-selected-count', chosen.length + ' specimen' + (chosen.length === 1 ? '' : 's') + ' selected');
    this.specimenContents.append(selectedCount);
    var inspect = button('⊕ Magnify', 'rsc-secondary', function () { self.inspect(); });
    var cut = button('✂ Cut test', 'rsc-secondary rsc-cut', function () { self.cutTest(); });
    inspect.disabled = !focus; cut.disabled = !focus || focus.cut;
    var actions = el('div', 'rsc-inspect-actions'); actions.append(inspect, cut);
    this.specimenContents.append(actions);
    if (focus && focus.cut) this.specimenContents.append(el('p', 'rsc-fineprint', 'Cut specimens remain in your classification log, but are marked as consumed for the host game.'));
  };

  SeedBench.prototype.setActive = function (id, toggle) {
    var u = this.visible().find(function (item) { return item.id === id; });
    if (!u) return;
    this.active = id;
    if (toggle) u.selected = !u.selected;
    this.refresh();
  };
  SeedBench.prototype.cycle = function (direction) {
    var visible = this.visible(); if (!visible.length) return;
    var index = visible.findIndex(function (u) { return u.id === this.active; }, this);
    if (index < 0) index = direction > 0 ? -1 : 0;
    index = (index + direction + visible.length) % visible.length;
    this.setActive(visible[index].id);
    this.canvas.focus();
    this.status('Focused ' + visible[index].id + '. Press Space to select, I to magnify or X to cut.');
  };
  SeedBench.prototype.clearSelection = function () {
    this.all.forEach(function (u) { u.selected = false; });
    this.refresh();
  };
  SeedBench.prototype.inspect = function () {
    var self = this;
    var u = this.visible().find(function (u) { return u.id === self.active; });
    if (!u) { this.status('Select a specimen to magnify.'); return; }
    this.inspected.add(u.id);
    this.log('magnify', { ids: [u.id] });
    this.openLens(u);
  };
  SeedBench.prototype.cutTest = function () {
    var self = this;
    var u = this.visible().find(function (u) { return u.id === self.active; });
    if (!u || u.cut) return;
    // A cut never automatically puts the specimen in a quality bin.
    u.cut = true;
    this.cut.add(u.id);
    this.inspected.add(u.id);
    this.log('cut-test', { ids: [u.id], consumed: true });
    this.openLens(u);
    this.status('Cut test recorded for ' + u.id + '. Specimen consumed; you still assign its classification.');
  };
  SeedBench.prototype.openLens = function (u) {
    var self = this;
    this.lastFocus = this.root.contains(document.activeElement) ? document.activeElement : this.canvas;
    var overlay = el('div', 'rsc-modal-shade');
    var modal = el('div', 'rsc-modal');
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Magnified specimen ' + u.id);
    var title = el('div', 'rsc-modal-header');
    title.append(el('span', '', 'HAND LENS / ' + u.id), el('span', '', u.cut ? 'CUT SECTION' : 'EXTERNAL EXAMINATION'));
    modal.append(title);
    var large = el('canvas', 'rsc-lens-canvas'); large.width = 350; large.height = 245;
    this.paintUnit(large.getContext('2d'), u, 175, 121, 7.2, true);
    modal.append(large);
    modal.append(el('p', 'rsc-modal-description', u.cut ? 'Section exposed. Record what you see; the cut specimen is consumed.' : u.opened ? 'Outer covering removed. Examine the visible surface and structure.' : 'Exterior visible. The interior remains concealed.'));
    var close = button('Close lens', 'rsc-primary', function () { overlay.remove(); if (self.lastFocus && typeof self.lastFocus.focus === 'function') self.lastFocus.focus(); });
    modal.append(close); overlay.append(modal); this.root.append(overlay);
    overlay.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close.click(); }
      if (e.key === 'Tab') { e.preventDefault(); close.focus(); }
    });
    close.focus();
  };

  SeedBench.prototype.applyPrep = function () {
    var action = this.prep;
    if (action === 'none') { this.status('No processing applied.'); return; }
    var focus = this.selected();
    if (!focus.length && this.active) focus = this.visible().filter(function (u) { return u.id === this.active; }, this);
    if (!focus.length) { this.status('Select one or more specimens before removing coverings.'); return; }
    this.snapshot();
    var changed = [];
    focus.forEach(function (u) {
      var expected = u.wrapper === 'winged' ? 'de-wing' : u.wrapper === 'fleshy' ? 'depulp' : u.wrapper === 'hard' ? 'crack' : 'none';
      if (!u.cut && !u.opened && action === expected) { u.opened = true; changed.push(u.id); }
    });
    this.log('processing', { method: action, attemptedIds: focus.map(function (u) { return u.id; }), changedIds: changed });
    this.status(changed.length + ' covering' + (changed.length === 1 ? '' : 's') + ' released. No interpretation made.');
  };

  SeedBench.prototype.transfer = function (units, destination, label) {
    if (!units.length || POOLS.indexOf(destination) < 0) return;
    var moved = units.filter(function (u) { return u.pool !== destination; });
    if (!moved.length) return;
    this.snapshot();
    moved.forEach(function (u) { u.pool = destination; u.selected = false; });
    this.active = null;
    this.moveCount += moved.length;
    this.log(label || 'transfer', { to: destination, ids: moved.map(function (u) { return u.id; }) });
    this.status(moved.length + ' unit' + (moved.length === 1 ? '' : 's') + ' transferred to ' + NAMES[destination] + '.');
  };
  SeedBench.prototype.transferSelected = function (destination) {
    var selected = this.selected();
    if (!selected.length && this.active) selected = this.visible().filter(function (u) { return u.id === this.active; }, this);
    if (!selected.length) { this.status('Select specimen(s), or use Sweep tray for the entire fraction.'); return; }
    this.transfer(selected, destination, 'hand-transfer');
  };
  SeedBench.prototype.sweep = function (destination) {
    this.transfer(this.visible(), destination, 'sweep-fraction');
  };

  SeedBench.prototype.shake = function (strength) {
    if (this.view !== 'main') { this.status('The sieve is set up on the main working tray. Switch to Working tray to shake.'); return; }
    var units = this.visible();
    if (!units.length) { this.status('Working tray is empty.'); return; }
    var self = this;
    this.actionSerial++;
    this.snapshot();
    var fallen = [];
    units.forEach(function (u) {
      if (u.cut) return; // Consumed cut samples cannot enter physical separation.
      var r = rand(self.seed, 'sieve:' + self.actionSerial + ':' + u.id);
      var effective = u.opened && u.wrapper === 'winged' ? u.size * .72 : u.size;
      var clearance = self.mesh / Math.max(.2, effective);
      var canPass = clearance >= 1;
      var chance = clamp((clearance - .78) * .5 * strength, .08, .86);
      u.vx += (rand(self.seed, 'sway:' + self.actionSerial + u.id) - .5) * 18 * strength;
      u.vy += (rand(self.seed, 'jiggle:' + self.actionSerial + u.id) - .5) * 13 * strength;
      if (canPass && r < chance) {
        fallen.push(u.id);
        self.effects.push({ x: u.x, y: u.y, type: 'drop', life: 32 });
        u.pool = 'fine'; u.selected = false;
      }
    });
    this.motion = 16;
    if (fallen.indexOf(this.active) >= 0) this.active = null;
    this.log('sieve-shake', { meshMm: this.mesh, movedIds: fallen, attempts: 1 });
    this.status('Sieve shaken. ' + fallen.length + ' particles passed into fines. Adjust mesh and shake again if desired.');
  };
  SeedBench.prototype.blow = function () {
    if (BINS.indexOf(this.view) >= 0 || this.view === 'air') { this.status('Choose Working tray or Sieve fines before operating the blower.'); return; }
    var units = this.visible();
    if (!units.length) { this.status('This fraction is empty.'); return; }
    var self = this;
    this.actionSerial++;
    this.snapshot();
    var caught = [];
    units.forEach(function (u) {
      if (u.cut) return; // Destructive tests are recorded, never re-processed.
      var r = rand(self.seed, 'air:' + self.actionSerial + ':' + u.id);
      var drag = u.opened && u.wrapper === 'winged' ? u.dragFactor * .55 : u.dragFactor;
      var mobility = drag * (self.fan / 100) / Math.sqrt(u.mass / 3);
      var chance = clamp((mobility - .16) * .8, 0, .92);
      u.vx += 7 * mobility; u.vy += (r - .5) * 8;
      if (r < chance) { caught.push(u.id); self.effects.push({ x: u.x, y: u.y, type: 'wind', life: 27 }); u.pool = 'air'; u.selected = false; }
    });
    this.motion = 18;
    if (caught.indexOf(this.active) >= 0) this.active = null;
    this.log('air-pulse', { strength: this.fan, movedIds: caught, source: this.view });
    this.status('Air pulse applied. ' + caught.length + ' particles moved to the air catch.');
  };

  SeedBench.prototype.resize = function () {
    if (!this.canvas || this.dead) return;
    var cssW = this.canvas.getBoundingClientRect().width || 860;
    var ratio = Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    this.canvas.width = Math.round(cssW * ratio);
    this.canvas.height = Math.round(cssW * (H / W) * ratio);
  };
  SeedBench.prototype.coords = function (event) {
    var r = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - r.left) * W / r.width, y: (event.clientY - r.top) * H / r.height };
  };
  SeedBench.prototype.hit = function (x, y) {
    var found = null, best = Infinity;
    this.visible().forEach(function (u) {
      var d = Math.hypot(u.x - x, u.y - y);
      if (d < 19 && d < best) { best = d; found = u; }
    });
    return found;
  };
  SeedBench.prototype.attachCanvas = function () {
    var self = this, canvas = this.canvas;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      canvas.focus();
      var p = self.coords(e);
      self.drag = { x: p.x, y: p.y, previous: p.x, distance: 0, target: self.hit(p.x, p.y), visited: new Set(), power: 0, lastPulse: 0 };
      if (self.mode === 'hand' && self.drag.target) self.drag.visited.add(self.drag.target.id);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!self.drag) return;
      var p = self.coords(e), d = self.drag;
      var diff = p.x - d.previous;
      d.distance += Math.abs(diff);
      if (self.mode === 'hand') {
        var hit = self.hit(p.x, p.y);
        if (d.distance > 18 && hit) { hit.selected = true; d.visited.add(hit.id); self.active = hit.id; }
        if (d.distance > 18) self.renderSpecimen();
      } else if (self.mode === 'sieve') {
        d.power += Math.abs(diff);
        if (d.power > 120) { self.shake(Math.min(1.6, d.power / 120)); d.power = 0; }
      } else if (self.mode === 'air') {
        d.power += Math.max(0, diff);
        if (d.power > 125) { self.blow(); d.power = 0; }
      }
      d.previous = p.x;
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!self.drag) return;
      var d = self.drag; self.drag = null;
      if (self.mode !== 'hand') return;
      // Drop a picked specimen onto a bin button, even though pointer capture stays on canvas.
      var pointX = e.clientX, pointY = e.clientY;
      var target = Array.from(self.binButtons.children).find(function (b) {
        var rect = b.getBoundingClientRect(); return pointX >= rect.left && pointX <= rect.right && pointY >= rect.top && pointY <= rect.bottom;
      });
      if (target && d.target) {
        if (!d.target.selected) d.target.selected = true;
        self.transferSelected(target.dataset.bin);
      } else if (d.distance <= 18 && d.target) {
        self.setActive(d.target.id, true);
      } else if (d.visited.size) {
        self.refresh();
      }
    });
    canvas.addEventListener('pointercancel', function () { self.drag = null; });
    canvas.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); self.cycle(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); self.cycle(-1); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (self.active) self.setActive(self.active, true); }
      else if (e.key.toLowerCase() === 'i') { e.preventDefault(); self.inspect(); }
      else if (e.key.toLowerCase() === 'x') { e.preventDefault(); self.cutTest(); }
      else if (e.key === '1' || e.key === '2' || e.key === '3') { e.preventDefault(); self.transferSelected(BINS[Number(e.key) - 1]); }
      else if (e.key.toLowerCase() === 'u') { e.preventDefault(); self.undo(); }
      else if (e.key.toLowerCase() === 's' && self.mode === 'sieve') { e.preventDefault(); self.shake(1); }
      else if (e.key.toLowerCase() === 'b' && self.mode === 'air') { e.preventDefault(); self.blow(); }
    });
  };

  SeedBench.prototype.paintUnit = function (ctx, u, x, y, magnify, detail) {
    var m = magnify || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(u.angle);
    var s = (u.size / 4.2) * m;
    ctx.scale(s, s);
    if (u.image && u.image.complete && !u.cut && !u.opened) {
      ctx.drawImage(u.image, -13, -12, 26, 24);
    } else if (u.cut) {
      ctx.fillStyle = '#624a31'; ctx.strokeStyle = '#b99a61'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Biological truth is used ONLY in painted cut/exposed observations,
      // never in HTML attributes, text classifications, IDs or CSS classes.
      if (u.source.truth === 'sound') {
        ctx.fillStyle = '#f1dcb0'; ctx.beginPath(); ctx.ellipse(1, 0, 9, 6.5, -.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b7ae6f'; ctx.beginPath(); ctx.moveTo(-4, 3); ctx.quadraticCurveTo(2, -2, 7, -4); ctx.stroke();
      } else if (u.source.truth === 'empty') {
        ctx.fillStyle = '#1b1a15'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#93785a'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = '#4d4430'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        for (var k = 0; k < 5; k++) { ctx.fillStyle = '#273026'; ctx.beginPath(); ctx.arc(-6 + k * 3, (k % 3 - 1) * 2.3, 1.4, 0, 7); ctx.fill(); }
      }
    } else if (u.opened || u.wrapper === 'naked') {
      var discoloured = u.opened && u.source.truth === 'rotted';
      ctx.fillStyle = discoloured ? '#665940' : (u.hue > .5 ? '#b69861' : '#977b51');
      ctx.strokeStyle = '#59462d'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, 0, 11, u.opened && u.source.truth === 'empty' ? 5.2 : 7, -.2, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#dec493'; ctx.lineWidth = .6;
      ctx.beginPath(); ctx.moveTo(-6, -2); ctx.quadraticCurveTo(0, -5, 6, 1); ctx.stroke();
      if (discoloured) { ctx.fillStyle = '#443e2c'; ctx.beginPath(); ctx.arc(4, 1, 2, 0, 7); ctx.fill(); }
    } else if (u.wrapper === 'winged') {
      ctx.fillStyle = '#c6af7d'; ctx.strokeStyle = '#978457'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-12, 2); ctx.quadraticCurveTo(7, -16, 25, -7); ctx.quadraticCurveTo(23, 11, -12, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#dfc997'; ctx.lineWidth = .75;
      ctx.beginPath(); ctx.moveTo(-8, 3); ctx.quadraticCurveTo(9, -2, 24, -7); ctx.stroke();
      ctx.fillStyle = '#695135'; ctx.beginPath(); ctx.ellipse(-10, 3, 6.5, 5.6, -.25, 0, 7); ctx.fill();
    } else if (u.wrapper === 'fleshy') {
      ctx.fillStyle = u.hue < .38 ? '#8d4c38' : '#aa723c'; ctx.strokeStyle = '#5c3d2d'; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 12, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d8a773'; ctx.globalAlpha = .4; ctx.beginPath(); ctx.ellipse(-4, -4, 4, 2.8, -.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#8e7853'; ctx.strokeStyle = '#4d3f2c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-11, -7); ctx.quadraticCurveTo(5, -16, 12, 0); ctx.quadraticCurveTo(7, 14, -8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    if (detail) {
      ctx.save(); ctx.textAlign = 'center'; ctx.font = '11px monospace'; ctx.fillStyle = '#ada993';
      ctx.fillText(u.id, x, Math.min(ctx.canvas.height - 10, y + 72)); ctx.restore();
    }
  };

  SeedBench.prototype.frame = function () {
    if (this.dead) return;
    var self = this;
    var c = this.canvas, ctx = c.getContext('2d');
    if (!ctx) return;
    var sx = c.width / W, sy = c.height / H;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Bench: grated mat, rim, work lamps, instrument markings.
    ctx.fillStyle = '#111813'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#243026'; ctx.fillRect(22, 26, W - 44, H - 66);
    ctx.strokeStyle = '#465444'; ctx.lineWidth = 2; ctx.strokeRect(22, 26, W - 44, H - 66);
    ctx.strokeStyle = 'rgba(196,177,116,.075)'; ctx.lineWidth = 1;
    for (var x = 42; x < W - 22; x += 27) { ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, H - 40); ctx.stroke(); }
    for (var y = 40; y < H - 38; y += 27) { ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(W - 22, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(0, H - 39, W, 39);
    ctx.fillStyle = '#a5a88e'; ctx.font = '12px monospace';
    ctx.fillText('TRAY / ' + NAMES[this.view].toUpperCase(), 31, 17);
    ctx.textAlign = 'right'; ctx.fillText('PARTICLES ' + fmt(this.count(this.view)), W - 28, 17); ctx.textAlign = 'left';
    ctx.fillStyle = '#7f9579'; ctx.font = '10px monospace';
    ctx.fillText(this.mode === 'sieve' ? 'MESH ' + this.mesh.toFixed(1) + ' mm' : this.mode === 'air' ? 'FAN ' + this.fan + '%' : 'PICK / BRUSH / TRANSFER', 30, H - 16);
    ctx.textAlign = 'right'; ctx.fillText('RADICLE / BENCH 03', W - 29, H - 16); ctx.textAlign = 'left';
    if (this.motion > 0) this.motion--;
    if (this.mode === 'sieve' && this.motion) {
      ctx.save(); ctx.globalAlpha = .13; ctx.strokeStyle = '#d9cda0';
      for (var a = 0; a < 5; a++) { ctx.beginPath(); ctx.moveTo(25, 60 + a * 41); ctx.lineTo(835, 60 + a * 41); ctx.stroke(); } ctx.restore();
    }
    if (this.mode === 'air' && this.motion) {
      ctx.save(); ctx.globalAlpha = .32; ctx.strokeStyle = '#b3d2a1'; ctx.lineWidth = 2;
      for (var b = 0; b < 6; b++) { ctx.beginPath(); ctx.moveTo(30, 63 + b * 42); ctx.bezierCurveTo(250, 47 + b * 42, 500, 72 + b * 42, 820, 63 + b * 42); ctx.stroke(); } ctx.restore();
    }
    var visible = this.visible();
    visible.forEach(function (u) {
      u.x = clamp(u.x + u.vx * .22, 48, W - 53);
      u.y = clamp(u.y + u.vy * .22, 58, H - 72);
      u.vx *= .91; u.vy *= .91;
      if (u.selected || u.id === self.active) {
        ctx.beginPath(); ctx.ellipse(u.x, u.y, 19, 16, 0, 0, 7);
        ctx.fillStyle = u.selected ? 'rgba(241,189,99,.28)' : 'rgba(198,225,174,.17)'; ctx.fill();
        ctx.strokeStyle = u.selected ? '#f1bd63' : '#a1c7a0'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      self.paintUnit(ctx, u, u.x, u.y, 1, false);
      if (u.cut) { ctx.fillStyle = '#df9e70'; ctx.beginPath(); ctx.arc(u.x + 13, u.y - 9, 3, 0, 7); ctx.fill(); }
    });
    this.effects = this.effects.filter(function (fx) {
      fx.life--;
      ctx.save(); ctx.globalAlpha = fx.life / 32;
      ctx.strokeStyle = fx.type === 'drop' ? '#e6c27d' : '#a8cebb'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fx.x, fx.y); ctx.lineTo(fx.x + (fx.type === 'drop' ? 1 : 40), fx.y + (fx.type === 'drop' ? 40 * (1 - fx.life / 32) : 0)); ctx.stroke(); ctx.restore();
      return fx.life > 0;
    });
    if (!visible.length) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#a7ac92'; ctx.font = '17px monospace'; ctx.fillText('THIS TRAY IS EMPTY', W / 2, H / 2); ctx.textAlign = 'left';
    }
    this.frameId = requestAnimationFrame(function () { self.frame(); });
  };

  SeedBench.prototype.commit = function () {
    var missing = this.all.filter(function (u) { return BINS.indexOf(u.pool) < 0; });
    if (missing.length) { this.status(missing.length + ' units are still in working fractions. Sweep or assign them before committing.'); return; }
    var result = { unitType: this.identified, unitCategory: this.category, processing: 'none', bins: { sound: [], questionable: [], chaff: [] }, inspected: Array.from(this.inspected), cut: Array.from(this.cut), elapsedMs: Date.now() - this.started };
    this.all.forEach(function (u) { result.bins[u.pool].push(u.id); });
    var processes = this.events.filter(function (e) { return e.action === 'processing'; });
    var chosen = Array.from(new Set(processes.map(function (e) { return e.method; })));
    result.processing = chosen.length > 1 ? 'mixed' : chosen[0] || 'none';
    result.processingSteps = processes;
    this.log('commit', { classified: this.all.length });
    result.workLog = this.events.slice();
    result.consumedIds = result.cut.slice();
    this.work.hidden = true;
    this.intro.hidden = false;
    this.intro.replaceChildren();
    this.intro.className = 'rsc-intro rsc-panel rsc-complete';
    var complete = el('div', 'rsc-intro-copy');
    complete.append(el('div', 'rsc-eyebrow', 'STATION REPORT'), el('h2', '', 'Cleaning log committed'), el('p', '', 'Classification and handling actions have been transmitted to the host game. No evaluation was performed.'));
    var tally = el('div', 'rsc-completion-counts');
    BINS.forEach(function (b) { tally.append(el('div', '', NAMES[b] + '  /  ' + result.bins[b].length)); });
    complete.append(tally);
    this.intro.append(complete);
    this.done(result);
    this.destroyAnimation();
  };
  SeedBench.prototype.destroyAnimation = function () {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    if (this.resizeWatch) { this.resizeWatch.disconnect(); this.resizeWatch = null; }
    this.frameId = null;
  };
  SeedBench.prototype.destroy = function () {
    this.dead = true;
    this.destroyAnimation();
    if (this.root && this.root.parentNode === this.host) this.root.remove();
  };

  window.RadicleSeedCleaning = {
    mount: function (container, input, onComplete) {
      if (container.__radicleSeedInstance) container.__radicleSeedInstance.destroy();
      var instance = new SeedBench(container, input, onComplete);
      // Non-global lifecycle handle; subsequent mounts on this container replace the previous one.
      Object.defineProperty(container, '__radicleSeedInstance', { value: instance, configurable: true, writable: true });
      return { destroy: function () { instance.destroy(); if (container.__radicleSeedInstance === instance) delete container.__radicleSeedInstance; } };
    }
  };
})();

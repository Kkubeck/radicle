(function() {
  var STORAGE_KEY = 'radicle_crew';

  var AVATARS = [
    { id: 'scientist', label: 'Scientist', img: 'images/avatar-scientist.png' },
    { id: 'botanist', label: 'Botanist', img: 'images/avatar-botanist.png' },
    { id: 'pilot', label: 'Pilot', img: 'images/avatar-pilot.png' },
    { id: 'researcher', label: 'Researcher', img: 'images/avatar-researcher.png' },
    { id: 'alien', label: 'Xeno-Botanist', img: 'images/avatar-alien.png' },
    { id: 'specimenbot', label: 'Specimen-Bot', img: 'images/avatar-specimenbot.png' }
  ];

  function getCrewState() {
    try {
      var s = localStorage.getItem(STORAGE_KEY);
      return s ? JSON.parse(s) : { name: '', avatar: '', registered: false, achievements: [] };
    } catch(e) {
      return { name: '', avatar: '', registered: false, achievements: [] };
    }
  }

  function saveCrewState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getAvatarImg(id) {
    for (var i = 0; i < AVATARS.length; i++) {
      if (AVATARS[i].id === id) return '<img src="' + AVATARS[i].img + '" alt="' + AVATARS[i].label + '" style="width: 100%; height: 100%; object-fit: contain;">';
    }
    return '<img src="' + AVATARS[0].img + '" alt="Scientist" style="width: 100%; height: 100%; object-fit: contain;">';
  }

  function getAvatarLabel(id) {
    for (var i = 0; i < AVATARS.length; i++) {
      if (AVATARS[i].id === id) return AVATARS[i].label;
    }
    return 'Botanist';
  }

  function buildAvatarPicker(selectedId) {
    var html = '<div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0.5rem 0;">';
    for (var i = 0; i < AVATARS.length; i++) {
      var a = AVATARS[i];
      var sel = (a.id === selectedId);
      html += '<div class="crew-avatar-pick' + (sel ? ' selected' : '') + '" onclick="window._crewPickAvatar(\'' + a.id + '\')" title="' + a.label + '">';
      html += '<div style="width: 70px; height: 85px; margin: 0 auto; overflow: hidden;"><img src="' + a.img + '" alt="' + a.label + '" style="width: 100%; height: 100%; object-fit: contain;"></div>';
      html += '<div style="font-size: 0.6rem; text-align: center; margin-top: 2px; color: ' + (sel ? 'var(--radicle-amber, #ffb000)' : 'var(--radicle-green, #33ff33)') + ';">' + a.label + '</div>';
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function buildSidebar() {
    var style = document.createElement('style');
    style.textContent = [
      '.crew-toggle {',
      '  position: fixed;',
      '  left: 0;',
      '  top: 50%;',
      '  transform: translateY(-50%);',
      '  z-index: 9998;',
      '  background: var(--radicle-panel, #111);',
      '  border: 1px solid var(--radicle-green, #33ff33);',
      '  border-left: none;',
      '  color: var(--radicle-green, #33ff33);',
      '  font-family: "Courier New", monospace;',
      '  font-size: 0.75rem;',
      '  padding: 12px 6px;',
      '  cursor: pointer;',
      '  writing-mode: vertical-rl;',
      '  text-orientation: mixed;',
      '  letter-spacing: 0.15em;',
      '  text-transform: uppercase;',
      '  transition: all 0.3s;',
      '  border-radius: 0 4px 4px 0;',
      '}',
      '.crew-toggle:hover {',
      '  box-shadow: 0 0 10px rgba(51, 255, 51, 0.3);',
      '  background: rgba(51, 255, 51, 0.08);',
      '}',
      '.crew-toggle.sidebar-open { left: 280px; }',
      '',
      '.crew-sidebar {',
      '  position: fixed;',
      '  left: -280px;',
      '  top: 0;',
      '  width: 280px;',
      '  height: 100vh;',
      '  z-index: 9999;',
      '  background: var(--radicle-panel, #111);',
      '  border-right: 1px solid var(--radicle-green, #33ff33);',
      '  box-shadow: 4px 0 20px rgba(0, 0, 0, 0.5);',
      '  transition: left 0.3s ease;',
      '  overflow-y: auto;',
      '  font-family: "Courier New", monospace;',
      '  color: var(--radicle-green, #33ff33);',
      '}',
      '.crew-sidebar.open { left: 0; }',
      '',
      '.crew-header {',
      '  padding: 1.2rem 1rem 0.8rem;',
      '  border-bottom: 1px solid #333;',
      '  text-align: center;',
      '}',
      '.crew-header h3 {',
      '  margin: 0 0 0.3rem 0;',
      '  color: var(--radicle-amber, #ffb000);',
      '  font-size: 0.85rem;',
      '  text-transform: uppercase;',
      '  letter-spacing: 0.15em;',
      '}',
      '.crew-name {',
      '  font-size: 1.1rem;',
      '  color: var(--radicle-green, #33ff33);',
      '  margin: 0.3rem 0;',
      '}',
      '',
      '.crew-section {',
      '  padding: 0.8rem 1rem;',
      '  border-bottom: 1px solid #222;',
      '}',
      '.crew-section-title {',
      '  color: var(--radicle-amber, #ffb000);',
      '  font-size: 0.7rem;',
      '  text-transform: uppercase;',
      '  letter-spacing: 0.15em;',
      '  margin-bottom: 0.4rem;',
      '}',
      '',
      '.crew-input {',
      '  background: var(--radicle-dark, #0a0a0a);',
      '  border: 1px solid var(--radicle-green, #33ff33);',
      '  color: var(--radicle-green, #33ff33);',
      '  font-family: "Courier New", monospace;',
      '  padding: 6px 8px;',
      '  width: 100%;',
      '  box-sizing: border-box;',
      '  font-size: 0.9rem;',
      '}',
      '.crew-btn {',
      '  background: var(--radicle-panel, #111);',
      '  border: 1px solid var(--radicle-green, #33ff33);',
      '  color: var(--radicle-green, #33ff33);',
      '  font-family: "Courier New", monospace;',
      '  padding: 6px 16px;',
      '  cursor: pointer;',
      '  text-transform: uppercase;',
      '  font-size: 0.75rem;',
      '  letter-spacing: 0.1em;',
      '  margin-top: 0.5rem;',
      '  width: 100%;',
      '  transition: all 0.2s;',
      '}',
      '.crew-btn:hover {',
      '  background: rgba(51, 255, 51, 0.1);',
      '  box-shadow: 0 0 8px rgba(51, 255, 51, 0.2);',
      '}',
      '',
      '.crew-avatar-frame {',
      '  width: 80px;',
      '  height: 110px;',
      '  border: 1px solid var(--radicle-green, #33ff33);',
      '  margin: 0.5rem auto;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  color: var(--radicle-green, #33ff33);',
      '  padding: 4px;',
      '}',
      '',
      '.crew-avatar-pick {',
      '  border: 1px solid #333;',
      '  padding: 4px;',
      '  cursor: pointer;',
      '  transition: all 0.2s;',
      '  border-radius: 4px;',
      '}',
      '.crew-avatar-pick:hover {',
      '  border-color: var(--radicle-green, #33ff33);',
      '  background: rgba(51, 255, 51, 0.05);',
      '}',
      '.crew-avatar-pick.selected {',
      '  border-color: var(--radicle-amber, #ffb000);',
      '  background: rgba(255, 176, 0, 0.08);',
      '  box-shadow: 0 0 6px rgba(255, 176, 0, 0.2);',
      '}',
      '',
      '.crew-achievement {',
      '  padding: 3px 0;',
      '  font-size: 0.75rem;',
      '  color: #666;',
      '}',
      '.crew-achievement.earned {',
      '  color: var(--radicle-green, #33ff33);',
      '}',
      '.crew-achievement.earned::before {',
      '  content: "\\2713 ";',
      '  color: var(--radicle-amber, #ffb000);',
      '}',
      '.crew-stat {',
      '  display: flex;',
      '  justify-content: space-between;',
      '  font-size: 0.8rem;',
      '  padding: 2px 0;',
      '}',
      '.crew-stat-val {',
      '  color: var(--radicle-amber, #ffb000);',
      '}'
    ].join('\n');
    document.head.appendChild(style);

    var toggle = document.createElement('div');
    toggle.className = 'crew-toggle';
    toggle.textContent = 'Crew ID';
    toggle.onclick = function() { toggleSidebar(); };
    document.body.appendChild(toggle);

    var sidebar = document.createElement('div');
    sidebar.className = 'crew-sidebar';
    sidebar.id = 'crewSidebar';
    document.body.appendChild(sidebar);

    renderSidebar();
  }

  function toggleSidebar() {
    var sidebar = document.getElementById('crewSidebar');
    var toggle = document.querySelector('.crew-toggle');
    if (!sidebar) return;
    var isOpen = sidebar.classList.contains('open');
    sidebar.classList.toggle('open');
    toggle.classList.toggle('sidebar-open');
    if (!isOpen) renderSidebar();
  }

  function renderSidebar() {
    var sidebar = document.getElementById('crewSidebar');
    if (!sidebar) return;
    // Every render rebuilds the panel with innerHTML, so a half-typed name
    // would be thrown away. Collapsing the drawer and picking an avatar both
    // re-render, and both are ordinary things to do mid-typing, so carry the
    // pending text across the rebuild instead of losing it.
    var pendingEl = document.getElementById('crewNameInput') ||
                    document.getElementById('crewEditName');
    var pendingName = pendingEl ? pendingEl.value : null;
    var state = getCrewState();
    var bench = {};
    try {
      var b = localStorage.getItem('radicle_bench');
      bench = b ? JSON.parse(b) : {};
    } catch(e) { bench = {}; }

    var day = bench.day || 1;
    var potCount = (bench.pots || []).length;
    var packetCount = (bench.packets || []).length;
    var selectedAvatar = state.avatar || 'botanist';

    if (!state.registered) {
      sidebar.innerHTML = [
        '<div class="crew-header">',
        '  <h3>Crew Registration</h3>',
        '  <div style="color: #666; font-size: 0.75rem; margin-top: 0.3rem;">RSV Thunderbird requires all botanists to register before accessing the propagation bay.</div>',
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Choose Your Role</div>',
        buildAvatarPicker(selectedAvatar),
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Your Name</div>',
        '  <input type="text" class="crew-input" id="crewNameInput" maxlength="24" placeholder="Enter name...">',
        '  <button class="crew-btn" onclick="window._crewRegister()">Register</button>',
        '</div>'
      ].join('\n');
      var input = document.getElementById('crewNameInput');
      if (input) {
        if (pendingName !== null) input.value = pendingName;
        input.addEventListener('keydown', function(e) {
          if (e.key === 'Enter') window._crewRegister();
        });
        setTimeout(function() { input.focus(); }, 100);
      }
    } else {
      var achievements = state.achievements || [];
      var achHTML = '';
      var possibleAch = [
        { id: 'first_sow', label: 'First Sowing' },
        { id: 'first_germ', label: 'First Germination' },
        { id: 'all_types', label: 'Identified All Dormancy Types' },
        { id: 'probe_explorer', label: 'Environmental Log Explorer' },
        { id: 'speed_run', label: 'Speed Run (all 40 in 180 days)' }
      ];
      for (var i = 0; i < possibleAch.length; i++) {
        var a = possibleAch[i];
        var earned = achievements.indexOf(a.id) !== -1;
        achHTML += '<div class="crew-achievement' + (earned ? ' earned' : '') + '">' + a.label + '</div>';
      }

      sidebar.innerHTML = [
        '<div class="crew-header">',
        '  <h3>Crew Manifest</h3>',
        '  <div class="crew-avatar-frame">' + getAvatarImg(selectedAvatar) + '</div>',
        '  <div class="crew-name" id="crewDisplayName">' + state.name + '</div>',
        '  <div style="color: #666; font-size: 0.7rem;">' + getAvatarLabel(selectedAvatar) + ', RSV Thunderbird</div>',
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Choose Avatar</div>',
        buildAvatarPicker(selectedAvatar),
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Name</div>',
        '  <div style="display: flex; gap: 4px;">',
        '    <input type="text" class="crew-input" id="crewEditName" value="' + state.name.replace(/"/g, '&quot;') + '" maxlength="24" style="flex: 1;">',
        '    <button class="crew-btn" onclick="window._crewSaveName()" style="width: auto; margin-top: 0; padding: 6px 10px;">Save</button>',
        '  </div>',
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Mission Status</div>',
        '  <div class="crew-stat"><span>Game Day</span><span class="crew-stat-val">' + day + ' / ' + ((self.DormancyEngine || {}).MISSION_DAYS || 1095) + '</span></div>',
        '  <div class="crew-stat"><span>Active Pots</span><span class="crew-stat-val">' + potCount + '</span></div>',
        '  <div class="crew-stat"><span>Seed Packets</span><span class="crew-stat-val">' + packetCount + '</span></div>',
        '</div>',
        '<div class="crew-section">',
        '  <div class="crew-section-title">Achievements</div>',
        achHTML,
        '</div>'
      ].join('\n');

      var editInput = document.getElementById('crewEditName');
      if (editInput && pendingName !== null) editInput.value = pendingName;
    }
  }

  window._crewPickAvatar = function(id) {
    var state = getCrewState();
    state.avatar = id;
    saveCrewState(state);
    renderSidebar();
  };

  window._crewRegister = function() {
    var input = document.getElementById('crewNameInput');
    if (!input) return;
    if (!input.value.trim()) {
      // Returning in silence reads as a dead button. Say what is missing.
      input.placeholder = 'Name required to register';
      input.focus();
      return;
    }
    var state = getCrewState();
    state.name = input.value.trim();
    state.avatar = state.avatar || 'botanist';
    state.registered = true;
    saveCrewState(state);

    var bench = {};
    try {
      var b = localStorage.getItem('radicle_bench');
      bench = b ? JSON.parse(b) : {};
    } catch(e) { bench = {}; }
    bench.log = bench.log || [];
    bench.log.push({ day: bench.day || 1, text: 'Crew member registered: ' + state.name + ' (' + getAvatarLabel(state.avatar) + ')' });
    localStorage.setItem('radicle_bench', JSON.stringify(bench));

    renderSidebar();
  };

  window._crewSaveName = function() {
    var input = document.getElementById('crewEditName');
    if (!input || !input.value.trim()) return;
    var state = getCrewState();
    state.name = input.value.trim();
    saveCrewState(state);
    renderSidebar();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildSidebar);
  } else {
    buildSidebar();
  }
})();

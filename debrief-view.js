// Radicle debrief view
//
// The single renderer for both debrief tiers, loaded by every page so the
// markup exists in one place. play.qmd shows the trial tier at the moment a pot
// is discarded; bench.qmd shows both tiers in the Lab Notebook. Two copies of
// this would drift exactly the way the two dormancy engines drifted in
// September, and the drift would be a leak rather than a wrong number.
//
// LEAK RULE FOR ANYONE EDITING THIS FILE: the trial tier renders only what
// game-state's trialDebrief hands it. Do not reach back into state, the pot, or
// trial.hidden to "helpfully" add the class, the requirement or a suggested
// next step. Every leak found in September was an annotation added to a view
// whose data model was already correct.
//
// Built one column wide on purpose. A debrief is a card stack, which reads the
// same at 390px as at full width; the dense trial tables next to it do not.
(function(root) {
  'use strict';

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function card(title, body, cls) {
    return '<div class="dbr-card' + (cls ? ' ' + cls : '') + '">' +
      (title ? '<div class="dbr-card-title">' + esc(title) + '</div>' : '') +
      body + '</div>';
  }

  function row(label, value) {
    return '<div class="dbr-row"><span class="dbr-label">' + esc(label) +
      '</span><span class="dbr-value">' + value + '</span></div>';
  }

  function treatmentLine(t) {
    var bits = [];
    bits.push(t.seed_count + ' seed');
    bits.push(t.scarified ? 'scarified' : 'untreated');
    if (t.media) bits.push(esc(t.media));
    bits.push(t.light ? 'surface sown' : (t.depth + 'mm depth'));
    return bits.join(', ');
  }

  // --- Trial tier --------------------------------------------------------
  // Observational only. Nothing here is information the player could not have
  // written down standing at the bench on the day.
  function renderTrialDebrief(d) {
    if (!d || !d.success) {
      return '<div class="dbr-stack">' +
        card(null, '<div class="dbr-empty">' + esc((d && d.msg) || 'No trial record.') + '</div>') +
        '</div>';
    }

    var html = '<div class="dbr-stack">';

    html += '<div class="dbr-head">' +
      '<div class="dbr-head-lot">' + esc(d.lot_label) + ' &middot; replicate ' + esc(d.replicate) + '</div>' +
      '<div class="dbr-head-sub">' + esc(d.pot_id) + ' &middot; sown day ' + d.sow_day +
        ' &middot; closed day ' + d.closed_day + ' &middot; ' + d.days_held + ' days held</div>' +
      '</div>';

    html += card('What you gave it',
      row('Treatment', treatmentLine(d.treatment)) +
      row('Placement', d.placements.length
        ? d.placements.map(function(p, i) {
            return esc(p.compartment) + (i === 0 ? '' : ' <span class="dbr-dim">d' + p.day + '</span>');
          }).join(' &rarr; ')
        : '--') +
      row('Cold accumulated', d.exposure.chill_days + ' chill-days') +
      row('Warmth accumulated', d.exposure.warm_days + ' warm-days'));

    html += card('What came of it',
      row('Germinated', d.outcome.germinated + ' of ' + d.treatment.seed_count +
        ' <span class="dbr-dim">(' + d.outcome.germ_pct + '%)</span>') +
      row('Died', String(d.outcome.dead)) +
      row('Still viable when closed', String(d.outcome.still_viable)) +
      row('Days to first emergence',
        d.outcome.days_to_first === null ? '<span class="dbr-dim">none</span>' : String(d.outcome.days_to_first)));

    // An empty timeline is a finding, not a blank. A seed that never changed
    // state is the single most common outcome of a wrong protocol, and saying
    // so is the teaching moment. Rendering nothing would read as a bug.
    var tl;
    if (!d.timeline.length) {
      tl = '<div class="dbr-empty">No change was ever observed. Across ' + d.days_held +
           ' days this pot produced no germination, no failure and no shift in signal. ' +
           'Nothing went wrong in the pot; nothing the pot needed ever arrived.</div>';
    } else {
      tl = '<ol class="dbr-timeline">';
      d.timeline.forEach(function(e) {
        tl += '<li class="dbr-ev dbr-ev-' + esc(e.kind) + '">' +
          '<span class="dbr-ev-day">d' + e.day + '</span> ' +
          '<span class="dbr-ev-text">' + esc(e.text) + '</span></li>';
      });
      tl += '</ol>';
    }
    html += card('What you saw', tl);

    if (d.siblings.length) {
      var sib = '<div class="dbr-sibs">';
      d.siblings.forEach(function(s) {
        sib += '<div class="dbr-sib">' +
          '<span class="dbr-sib-rep">' + esc(s.replicate) + '</span>' +
          '<span class="dbr-sib-body">' +
            (s.scarified ? 'scarified' : 'untreated') +
            (s.compartment ? ', ' + esc(s.compartment) : '') +
            ', ' + s.chill_days + ' chill-days' +
            ' &middot; ' + (s.germ_pct === null ? '--' : s.germ_pct + '% germinated') +
            (s.still_running ? ' <span class="dbr-dim">(still running)</span>' : '') +
          '</span></div>';
      });
      sib += '</div>';
      html += card('Your other replicates of this lot', sib);
    }

    if (d.hypothesis) {
      html += card('What you predicted', '<div class="dbr-quote">' + esc(d.hypothesis) + '</div>');
    }
    if (d.note) {
      html += card('Your note on this replicate', '<div class="dbr-quote">' + esc(d.note) + '</div>');
    }

    html += '<div class="dbr-foot">The determination for this lot is still open. ' +
      'Close the lot to see what it actually was.</div>';

    html += '</div>';
    return html;
  }

  // --- Lot tier ----------------------------------------------------------
  function renderLotDebrief(d) {
    if (!d || !d.available) {
      return '<div class="dbr-stack">' +
        card(null, '<div class="dbr-empty">' + esc((d && d.msg) || 'Not available.') + '</div>',
             'dbr-locked') + '</div>';
    }

    var a = d.answer;
    var html = '<div class="dbr-stack">';

    html += '<div class="dbr-head dbr-head-reveal">' +
      '<div class="dbr-head-lot">Seed Lot #' + esc(d.taxon_id) +
        (d.reason === 'mission_end' ? ' <span class="dbr-dim">(opened at mission end)</span>' : '') + '</div>' +
      (a ? '<div class="dbr-binomial">' + esc(a.taxon) + '</div>' +
           '<div class="dbr-head-sub">' + esc(a.family) + '</div>'
         : '<div class="dbr-head-sub">Identity was not recorded for this lot.</div>') +
      '</div>';

    if (d.identification) {
      html += card('Your determination',
        d.identification.correct
          ? '<div class="dbr-correct">Correct. You called it <strong>' +
              esc(d.identification.guessed) + '</strong>.</div>'
          : '<div class="dbr-wrong">You called it <strong>' + esc(d.identification.guessed) +
              '</strong>.' + (a ? ' It was <strong>' + esc(a.genus) + '</strong>.' : '') + '</div>');
    } else {
      html += card('Your determination',
        '<div class="dbr-empty">Never attempted. The ship arrived first.</div>');
    }

    if (a) {
      var req = [];
      if (a.needs_scarification) req.push('the coat opened');
      if (a.warm_days_req > 0) req.push(a.warm_days_req + ' warm-days');
      if (a.chill_days_req > 0) req.push(a.chill_days_req + ' chill-days');
      html += card('What it needed',
        row('Dormancy', esc(a.dormancy_class_label || a.dormancy_class) +
          ' <span class="dbr-dim">(' + esc(a.dormancy_class) + ')</span>') +
        (a.dormancy_level && a.dormancy_level !== 'not specified'
          ? row('Level', esc(a.dormancy_level)) : '') +
        row('Requirement', req.length ? req.join(', then ') : 'no dormancy block') +
        (a.treatment ? row('Published protocol', esc(a.treatment)) : ''));
    }

    var tr = '';
    d.trials.forEach(function(t) {
      tr += '<div class="dbr-trial dbr-verdict-' + esc(t.divergence.verdict) + '">' +
        '<div class="dbr-trial-head">Replicate ' + esc(t.replicate) +
          ' <span class="dbr-dim">' + esc(t.pot_id) + ' &middot; sown d' + t.sow_day +
          ' &middot; ' + t.seed_count + ' seed, ' + (t.scarified ? 'scarified' : 'untreated') +
          '</span></div>' +
        '<div class="dbr-trial-nums">' + t.germinated + '/' + t.seed_count +
          ' germinated (' + t.germ_pct + '%) &middot; ' + t.chill_days + ' chill-days &middot; ' +
          t.warm_days + ' warm-days</div>' +
        '<div class="dbr-trial-verdict">' + esc(t.divergence.text) + '</div>' +
        '</div>';
    });
    html += card('Where each replicate and the requirement parted company', tr);

    if (d.hypothesis) {
      html += card('What you predicted at the time', '<div class="dbr-quote">' + esc(d.hypothesis) + '</div>');
    }

    html += '</div>';
    return html;
  }

  root.RadicleDebrief = {
    renderTrial: renderTrialDebrief,
    renderLot: renderLotDebrief
  };
})(typeof window !== 'undefined' ? window : this);

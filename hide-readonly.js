// Hide quarto-live editor cards only for cells Quarto marked as read-only.
// This preserves edit:true cells while removing the visible source UI for
// edit:false cells after the runtime mounts them.

(function() {
  function markReadOnlyCells() {
    document.querySelectorAll('.cell[data-edit="false"]').forEach(function(cell) {
      cell.classList.add('radicle-readonly-cell');

      cell.querySelectorAll('.exercise-cell > .card.exercise-editor').forEach(function(card) {
        card.classList.add('radicle-hidden');
      });
    });

    document.querySelectorAll('.cell[data-edit="true"]').forEach(function(cell) {
      cell.classList.remove('radicle-readonly-cell');

      cell.querySelectorAll('.exercise-cell > .card.exercise-editor').forEach(function(card) {
        card.classList.remove('radicle-hidden');
      });
    });
  }

  function hidePreviewChrome() {
    document.querySelectorAll('div[role="dialog"]').forEach(function(dialog) {
      var text = (dialog.textContent || '').trim().toUpperCase();
      var className = dialog.className || '';
      var labelledBy = dialog.getAttribute('aria-labelledby') || '';

      if (
        text === 'RENDER' ||
        text.indexOf('RENDER') !== -1 ||
        className.indexOf('quarto') !== -1 ||
        labelledBy.indexOf('quarto') !== -1
      ) {
        dialog.classList.add('radicle-preview-hidden');
      }
    });
  }

  // Run immediately and on DOM changes
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      markReadOnlyCells();
      hidePreviewChrome();
    });
  } else {
    markReadOnlyCells();
    hidePreviewChrome();
  }

  // MutationObserver for dynamically created elements
  var observer = new MutationObserver(function() {
    markReadOnlyCells();
    hidePreviewChrome();
  });
  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true
  });
})();

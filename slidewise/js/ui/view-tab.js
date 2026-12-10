/* js/ui/view-tab.js — OWNER: P agent. View tab ribbon groups. */
(function () {
  'use strict';
  var SW = window.SW;
  function st() { return SW.store.state; }
  SW.onReady(function () {
    SW.cmd.register('status.grayscale', { label: 'Grayscale', icon: 'p-gray', run: function () { document.getElementById('sw-workspace').classList.toggle('sw-grayscale'); SW.store.setState({ grayscale: !st().grayscale }); }, isActive: function () { return !!st().grayscale; } });
    if (!SW.ribbon) return;
    function view(v, label) { return { type: 'button', id: 'p-view-' + v, label: label, icon: 'p-view-' + v, size: 'large', cmd: 'view.' + v, toggle: true }; }
    SW.ribbon.addGroup('view', { id: 'presentation-views', label: 'Presentation Views', order: 10, controls: [view('normal', 'Normal'), view('outline', 'Outline View'), view('sorter', 'Slide Sorter'), view('notes', 'Notes Page'), view('reading', 'Reading View')] });
    SW.ribbon.addGroup('view', { id: 'master-views', label: 'Master Views', order: 20, controls: [{ type: 'button', id: 'p-master', label: 'Slide Master', icon: 'd-master', size: 'large', cmd: 'master.open' }] });
    /* merges into the editor's Show group (Ruler, Gridlines, Guides) */
    SW.ribbon.addGroup('view', { id: 'view-show', label: 'Show', order: 30, controls: [{ type: 'button', id: 'p-notes-toggle', label: 'Notes', icon: 'p-view-notes', size: 'large', cmd: 'view.notes.toggle', toggle: true }] });
    SW.ribbon.addGroup('view', { id: 'zoom', label: 'Zoom', order: 40, controls: [
      { type: 'button', id: 'p-zoom', label: 'Zoom', icon: 'p-zoom', size: 'large', cmd: 'status.zoomDialog' },
      { type: 'button', id: 'p-fit', label: 'Fit to Window', icon: 'p-fit', size: 'large', cmd: 'status.fit' }] });
    SW.ribbon.addGroup('view', { id: 'color', label: 'Color/Grayscale', order: 50, controls: [{ type: 'button', id: 'p-gray', label: 'Grayscale', icon: 'p-gray', size: 'large', cmd: 'status.grayscale', toggle: true }] });
  }, 75);
  if (SW.icons) SW.icons.register('p-gray', '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor"/>');
})();

import {
  kindNames,
  stateNames,
  relationNames,
  normalize,
  completed,
  indexGraph,
  pathTo,
  summarize,
  matches,
  visibleGraph,
  errorCategory,
  kindStyles,
  statusStyles,
  discoveryTimeline,
} from './data.js';
import { GraphView } from './graph.js';
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
const integer = new Intl.NumberFormat('fr-FR'),
  percent = (value) =>
    new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
      value,
    ) + ' %';
const time = (value) =>
  new Date(value).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
const statusColors = {
  done: '#7dd8ad',
  raw: '#c3d6a3',
  catalogue: '#a5bf8f',
  processing: '#b4f3d2',
  pending: '#6c8275',
  blocked: '#dca384',
};
const kindColors = Object.fromEntries(
  Object.entries(kindStyles).map(([kind, style]) => [kind, style.accent]),
);
function decorateFamily(element, kind) {
  const style = kindStyles[kind] || kindStyles.component;
  element.dataset.kind = kind;
  for (const [key, value] of Object.entries(style))
    element.style.setProperty('--family-' + key, value);
  return element;
}
const familyBadge = (kind) => decorateFamily(el('span', kindNames[kind], 'kind-badge'), kind);
let legendSignature = '';
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem('reset:lab-ui-v2') || '{}');
} catch {}
let snapshot = null,
  index = null,
  analytics = null,
  selected = null,
  scopeAnchor = null,
  root = null,
  view = ['map', 'table', 'log'].includes(saved.view) ? saved.view : 'map',
  page = 0,
  sort = 'name',
  lastDetail = '',
  history = [],
  refreshing = false,
  queued = false,
  analyticsAt = 0,
  analyticsFetching = false,
  logReason = null;
let pins = Array.isArray(saved.pins) ? saved.pins : [],
  collapsed = new Set(),
  follow = false,
  insightsOpen = saved.insights !== false;
const filters = { query: '', status: 'all', kind: 'all', evidence: 'all', pinnedOnly: false, pins };
const graph = new GraphView($('graph'), $('minimap'), $('graph-tooltip'), {
  select: (id) => select(id),
  clear: () => clearSelection(),
  toggle: (id) => {
    stopReplay();
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    selected = id;
    updateGraph(false);
    renderBreadcrumb();
    renderDetail();
  },
  onZoom: (value) => ($('zoom-value').textContent = value + ' %'),
  onLinks: (shown, total) => {
    $('link-summary').textContent =
      `${shown} / ${total} liens affichés · Cliquez sur un objet pour voir tous ses liens directs.`;
  },
});
let replay = null,
  replayFrame = null;
const replayDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
const replayDisabled = new Map();
function replayControls(active) {
  $('replay-controls').hidden = !active;
  $('replay-open').disabled = active;
  const ids = [
    'scope',
    'depth',
    'collapse-all',
    'follow',
    'color-mode',
    'link-mode',
    'search',
    'filter-status',
    'filter-kind',
    'filter-evidence',
    'pins-only',
    'reset-filters',
  ];
  if (active) {
    for (const control of [...ids.map($), ...document.querySelectorAll('#map-legend button')]) {
      replayDisabled.set(control, control.disabled);
      control.disabled = true;
    }
  } else {
    for (const [control, disabled] of replayDisabled) control.disabled = disabled;
    replayDisabled.clear();
  }
}
function showReplay(jump = false) {
  if (!replay) return;
  const current = replay.timeline.groups.filter((g) => g.progress <= replay.progress);
  const count = current.reduce((sum, g) => sum + g.nodes.length, 0),
    last = current.at(-1);
  graph.setReplay({
    births: replay.timeline.births,
    progress: replay.progress,
    duration: replay.duration,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    jump,
  });
  const countText = `${count} / ${replay.timeline.total} objets`;
  if ($('replay-count').textContent !== countText) $('replay-count').textContent = countText;
  $('visible-count').textContent = countText + ' · relecture';
  $('replay-seek').value = Math.round(replay.progress * 1000);
  const currentText =
    replay.progress >= 1
      ? 'Relecture terminée'
      : last
        ? last.nodes
            .slice(0, 3)
            .map((n) => n.name)
            .join(' · ') + (last.nodes.length > 3 ? ` + ${last.nodes.length - 3}` : '')
        : 'Début de la découverte';
  if ($('replay-current').textContent !== currentText)
    $('replay-current').textContent = currentText;
  $('replay-date').textContent = last?.at ? replayDate.format(last.at) : '';
  $('replay-toggle').textContent = replay.playing
    ? 'Suspendre'
    : replay.progress >= 1
      ? 'Rejouer'
      : 'Reprendre';
}
function animateReplay(now) {
  replayFrame = null;
  if (!replay?.playing) return;
  if (document.visibilityState === 'hidden') {
    replay.last = null;
    return;
  }
  if (replay.last !== null)
    replay.progress = Math.min(1, replay.progress + (now - replay.last) / (replay.duration * 1000));
  replay.last = now;
  if (now - replay.painted >= 33 || replay.progress >= 1) {
    replay.painted = now;
    if (replay.progress >= 1) replay.playing = false;
    showReplay();
  }
  if (replay.playing) replayFrame = requestAnimationFrame(animateReplay);
}
function playReplay() {
  if (!replay) return;
  if (replay.progress >= 1) {
    replay.progress = 0;
    graph.autoFit = true;
  }
  replay.playing = true;
  replay.last = null;
  showReplay();
  if (replayFrame === null) replayFrame = requestAnimationFrame(animateReplay);
}
function stopReplay() {
  if (!replay) return;
  cancelAnimationFrame(replayFrame);
  replayFrame = null;
  replay = null;
  graph.setReplay(null);
  replayControls(false);
  legendSignature = '';
  updateGraph(true);
}
$('replay-open').onclick = async () => {
  if (!snapshot?.nodes.length) return;
  const button = $('replay-open');
  button.disabled = true;
  button.textContent = 'Préparation…';
  let source, proposals;
  try {
    const exported = await api('/api/export');
    if (exported.root !== snapshot.root) throw Error('L’objectif a changé. Relancez la relecture.');
    source = { ...exported, hits: null };
    proposals = exported.proposals;
  } catch (error) {
    message('Impossible de préparer la chronologie : ' + error.message);
    button.disabled = false;
    return;
  } finally {
    button.textContent = 'Rejouer les découvertes';
  }
  switchView('map');
  follow = false;
  $('follow').checked = false;
  const replayIndex = indexGraph(source);
  replay = {
    timeline: discoveryTimeline(source, proposals),
    progress: 0,
    duration: Number($('replay-duration').value),
    playing: false,
    last: null,
    painted: 0,
  };
  graph.setData(source, replayIndex, null, {
    fit: true,
    colorMode: $('color-mode').value,
    linkMode: $('link-mode').value === 'selection' ? 'light' : $('link-mode').value,
  });
  replayControls(true);
  showReplay(true);
  playReplay();
  $('link-summary').textContent =
    'Les nouveaux liens se tracent, puis s’allègent pour laisser lire la progression.';
  $('replay-controls').scrollIntoView({ block: 'start' });
};
$('replay-toggle').onclick = () => {
  if (!replay) return;
  if (replay.playing) {
    replay.playing = false;
    cancelAnimationFrame(replayFrame);
    replayFrame = null;
    showReplay();
  } else playReplay();
};
$('replay-restart').onclick = () => {
  if (!replay) return;
  replay.progress = 0;
  graph.autoFit = true;
  showReplay(true);
  playReplay();
};
$('replay-close').onclick = stopReplay;
$('replay-duration').onchange = () => {
  if (replay) {
    replay.duration = Number($('replay-duration').value);
    replay.last = null;
    showReplay();
  }
};
$('replay-seek').oninput = () => {
  if (!replay) return;
  replay.progress = Number($('replay-seek').value) / 1000;
  replay.last = null;
  if (replay.progress >= 1) replay.playing = false;
  showReplay(true);
};
function save() {
  try {
    localStorage.setItem('reset:lab-ui-v2', JSON.stringify({ view, pins, insights: insightsOpen }));
  } catch {}
}
function message(text) {
  $('error').hidden = !text;
  $('error').textContent = text || '';
}
async function api(path, data) {
  const response = await fetch(
    path,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error || `Erreur ${response.status}`);
  return result;
}
async function action(path, data = {}) {
  try {
    message('');
    await api(path, data);
    lastDetail = '';
    analyticsAt = 0;
    await refresh();
    return true;
  } catch (error) {
    message(error.message);
    return false;
  }
}
$('start').onclick = () => action('/api/start');
$('pause').onclick = () => action('/api/pause');
$('goal-form').onsubmit = (event) => {
  event.preventDefault();
  action('/api/goal', { name: $('goal').value });
};
$('online').onchange = () => action('/api/settings', { online: $('online').checked });
$('settings-form').onsubmit = async (event) => {
  event.preventDefault();
  const ok = await action('/api/settings', {
    interval: Number($('interval').value),
    maxNodes: Number($('maxNodes').value),
    maxDepth: Number($('maxDepth').value),
    workerCount: Number($('workerCount').value),
  });
  $('settings-saved').textContent = ok ? 'Enregistré' : '';
};
function switchView(next) {
  if (next !== 'map') stopReplay();
  view = next;
  for (const button of document.querySelectorAll('[data-view]')) {
    const active = button.dataset.view === view;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    $('panel-' + button.dataset.view).hidden = !active;
  }
  save();
  if (view === 'map') requestAnimationFrame(() => graph.resize());
  renderVisibleCount();
}
for (const button of document.querySelectorAll('[data-view]')) {
  button.onclick = () => switchView(button.dataset.view);
  button.onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...document.querySelectorAll('[data-view]')],
      i = tabs.indexOf(button),
      next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? tabs.length - 1
            : (i + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    switchView(tabs[next].dataset.view);
    tabs[next].focus();
  };
}
function readFilters() {
  filters.query = $('search').value;
  filters.status = $('filter-status').value;
  filters.kind = $('filter-kind').value;
  filters.evidence = $('filter-evidence').value;
  filters.pinnedOnly = $('pins-only').checked;
  filters.pins = pins;
  page = 0;
  updateGraph(true);
  renderTable();
  renderJournal();
  renderVisibleCount();
}
for (const id of ['search', 'filter-status', 'filter-kind', 'filter-evidence', 'pins-only'])
  $(id).addEventListener(id === 'search' ? 'input' : 'change', readFilters);
function resetFilters() {
  for (const id of ['filter-status', 'filter-kind', 'filter-evidence']) $(id).value = 'all';
  $('search').value = '';
  $('pins-only').checked = false;
  readFilters();
}
$('reset-filters').onclick = resetFilters;
for (const button of document.querySelectorAll('.metric'))
  button.onclick = () => {
    resetFilters();
    if (button.dataset.status) $('filter-status').value = button.dataset.status;
    if (button.dataset.evidence) $('filter-evidence').value = button.dataset.evidence;
    readFilters();
    switchView('table');
  };
$('scope').onchange = () => {
  if ($('scope').value === 'all') collapsed.clear();
  follow = false;
  $('follow').checked = false;
  updateGraph(true);
};
$('depth').onchange = () => updateGraph(true);
$('color-mode').onchange = () => updateGraph(false);
$('link-mode').onchange = () => updateGraph(false);
$('collapse-all').onclick = () => {
  collapsed.clear();
  $('scope').value = 'overview';
  $('depth').value = '1';
  updateGraph(true);
};
$('follow').onchange = () => {
  follow = $('follow').checked;
  if (follow && snapshot?.engine.current) showCurrent();
};
$('current').onclick = showCurrent;
function showCurrent() {
  const id = snapshot?.engine.current;
  if (!id) return;
  $('scope').value = 'neighbors';
  switchView('map');
  select(id, { internal: true });
}
$('fit').onclick = () => graph.fit();
$('zoom-in').onclick = () => graph.zoom(1.25);
$('zoom-out').onclick = () => graph.zoom(0.8);
$('root-focus').onclick = () => {
  resetFilters();
  $('scope').value = 'overview';
  select(root);
  updateGraph(true);
};
$('save-png').onclick = () => graph.exportPNG();
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('panel-map').requestFullscreen();
  } catch (error) {
    message(error.message);
  }
};
$('chart-mode').onchange = renderHistory;
$('sort').onchange = () => {
  sort = $('sort').value;
  page = 0;
  renderTable();
};
$('prev-page').onclick = () => {
  page--;
  renderTable();
};
$('next-page').onclick = () => {
  page++;
  renderTable();
};
$('log-level').onchange = () => {
  logReason = null;
  renderJournal();
};
$('back').onclick = () => {
  const id = history.pop();
  if (id) select(id, { remember: false });
};
$('pin').onclick = () => {
  if (!selected) return;
  pins = pins.includes(selected) ? pins.filter((id) => id !== selected) : [...pins, selected];
  filters.pins = pins;
  save();
  renderPin();
  renderTable();
  if (filters.pinnedOnly) updateGraph(true);
};
$('copy-link').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('copy-link').textContent = 'Lien copié';
    setTimeout(() => ($('copy-link').textContent = 'Copier le lien'), 1500);
  } catch {
    message('Copiez le lien depuis la barre d’adresse du navigateur.');
  }
};
$('toggle-insights').onclick = () => {
  insightsOpen = !insightsOpen;
  applyInsights();
  save();
};
function applyInsights() {
  $('insights').hidden = !insightsOpen;
  $('toggle-insights').setAttribute('aria-expanded', String(insightsOpen));
  $('toggle-insights').textContent = insightsOpen
    ? 'Masquer les graphiques'
    : 'Afficher les graphiques';
  if (insightsOpen) renderHistory();
}
function renderPin() {
  $('pin').disabled = !selected;
  $('copy-link').disabled = !selected;
  $('pin').textContent = pins.includes(selected) ? 'Désépingler' : 'Épingler';
  $('pin').setAttribute('aria-pressed', String(pins.includes(selected)));
  $('back').disabled = !history.length;
}
function clearSelection() {
  stopReplay();
  if (selected) {
    history.push(selected);
    history = history.slice(-100);
    scopeAnchor = selected;
  }
  selected = null;
  follow = false;
  $('follow').checked = false;
  lastDetail = '';
  try {
    window.history.replaceState(null, '', location.pathname + location.search);
  } catch {}
  if ($('link-mode').value === 'selection') $('link-mode').value = 'light';
  updateGraph(false);
  renderBreadcrumb();
  renderPin();
  renderTable();
  renderDetail();
}
async function select(id, { remember = true, internal = false } = {}) {
  stopReplay();
  if (!index?.byId.has(id)) return;
  if (!internal) {
    follow = false;
    $('follow').checked = false;
  }
  if (remember && selected && selected !== id) history.push(selected);
  history = history.slice(-100);
  selected = id;
  lastDetail = '';
  try {
    window.history.replaceState(null, '', '#objet=' + encodeURIComponent(id));
  } catch {}
  if (!graph.byId?.has(id)) $('scope').value = 'branch';
  updateGraph(false);
  if (view === 'map') graph.center(id);
  renderBreadcrumb();
  renderPin();
  renderTable();
  await renderDetail();
}
function updateGraph(fit = false) {
  if (!snapshot || replay) return;
  const display = visibleGraph(snapshot, {
    mode: $('scope').value,
    selected: selected || scopeAnchor || root,
    depth: Number($('depth').value),
    collapsed,
    filters,
  });
  graph.setData(display, index, selected, {
    fit,
    collapsed,
    colorMode: $('color-mode').value,
    linkMode: $('link-mode').value,
  });
  $('depth').disabled = ['all', 'neighbors'].includes($('scope').value);
  $('map-empty').hidden = !display.hits || display.hits.size > 0;
  renderLegend();
  renderVisibleCount();
}
function renderLegend() {
  const stateMode = $('color-mode').value === 'status',
    stats = summarize(snapshot);
  const signature = JSON.stringify([
    stateMode,
    stats.types,
    stats.counts,
    filters.kind,
    filters.status,
  ]);
  if (signature === legendSignature) return;
  legendSignature = signature;
  const legend = $('map-legend');
  legend.replaceChildren();
  const entries = stateMode
    ? Object.keys(statusStyles).filter((key) => stats.counts[key] > 0)
    : Object.keys(kindStyles).filter((key) => key !== 'goal' && stats.types[key] > 0);
  for (const key of entries) {
    const count = stateMode ? stats.counts[key] : stats.types[key],
      style = stateMode ? statusStyles[key] : kindStyles[key];
    const button = el('button', undefined, 'family-filter');
    button.disabled = !!replay;
    button.dataset.family = key;
    for (const [k, v] of Object.entries(style)) button.style.setProperty('--family-' + k, v);
    button.setAttribute(
      'aria-pressed',
      String((stateMode ? filters.status : filters.kind) === key),
    );
    button.append(el('span', stateMode ? stateNames[key] : kindNames[key]), el('strong', count));
    button.onclick = () => {
      const control = $(stateMode ? 'filter-status' : 'filter-kind');
      control.value = control.value === key ? 'all' : key;
      readFilters();
    };
    legend.append(button);
  }
  legend.append(
    el('span', 'Cliquer une famille pour filtrer · Pointillés : prérequis', 'legend-help'),
  );
}
function filteredNodes() {
  return snapshot ? snapshot.nodes.filter((node) => matches(node, filters)) : [];
}
function renderVisibleCount() {
  if (!snapshot) return;
  if (replay) return;
  const matching = filteredNodes().length;
  $('visible-count').textContent =
    view === 'map'
      ? `${graph.positions.length} affichés / ${snapshot.nodes.length} objets`
      : `${matching} résultat${matching === 1 ? '' : 's'} / ${snapshot.nodes.length} objets`;
}
function renderBreadcrumb() {
  if (!index) return;
  const path = pathTo(index, selected || root);
  $('breadcrumb').replaceChildren();
  for (const [idIndex, id] of path.entries()) {
    if (idIndex) $('breadcrumb').append(el('span', '/'));
    const node = index.byId.get(id);
    if (!node) continue;
    const button = el('button', node.name);
    button.title = node.name;
    button.onclick = () => select(id);
    $('breadcrumb').append(button);
  }
  requestAnimationFrame(() => ($('breadcrumb').scrollLeft = $('breadcrumb').scrollWidth));
}
function renderStats() {
  const stats = summarize(snapshot);
  $('count-nodes').textContent = integer.format(stats.total);
  $('count-links').textContent = integer.format(stats.links);
  $('count-done').textContent = integer.format(stats.counts.done);
  $('count-processing').textContent = integer.format(stats.counts.processing);
  $('count-pending').textContent = integer.format(stats.counts.pending);
  $('count-blocked').textContent = integer.format(stats.counts.blocked);
  $('count-cited').textContent = integer.format(stats.cited);
  $('coverage').textContent = percent(stats.coverage);
  $('max-depth').textContent = stats.depth;
  $('count-machines').textContent = stats.machines;
  $('count-bases').textContent = stats.natural;
  const groups = [
    ['done', 'Étudiés IA'],
    ['base', 'Catalogue'],
    ['processing', 'En cours'],
    ['pending', 'À étudier'],
    ['blocked', 'À revoir'],
  ];
  $('coverage-bar').replaceChildren();
  $('coverage-legend').replaceChildren();
  for (const [key, label] of groups) {
    const count = key === 'base' ? stats.counts.raw + stats.counts.catalogue : stats.counts[key];
    if (!count) continue;
    const color = key === 'base' ? statusColors.raw : statusColors[key];
    const segment = el('span');
    segment.style.width = `${(count / stats.total) * 100}%`;
    segment.style.background = color;
    segment.title = `${label} : ${count}`;
    $('coverage-bar').append(segment);
    const button = el('button');
    const dot = el('i');
    dot.style.background = color;
    button.append(dot, el('span', `${label} ${count}`));
    button.onclick = () => {
      resetFilters();
      $('filter-status').value = key;
      readFilters();
      switchView('table');
    };
    $('coverage-legend').append(button);
  }
  $('coverage-bar').setAttribute(
    'aria-label',
    `${stats.treated} objets traités ou au catalogue sur ${stats.total}, soit ${percent(stats.coverage)}. ${stats.counts.blocked} à revoir.`,
  );
  const types = Object.entries(stats.types)
    .filter(([kind]) => kind !== 'goal')
    .sort((a, b) => b[1] - a[1]);
  $('kind-bars').replaceChildren(
    ...types.slice(0, 4).map(([kind, count]) => {
      const row = el('div', undefined, 'kind-row'),
        track = el('div', undefined, 'kind-track'),
        bar = el('i');
      bar.style.width = `${(count / Math.max(1, stats.total)) * 100}%`;
      bar.style.background = kindColors[kind];
      track.append(bar);
      row.append(el('span', kindNames[kind]), track, el('strong', count));
      return row;
    }),
  );
}
function renderHistory() {
  if (!analytics || !insightsOpen) return;
  const bins = analytics.bins,
    mode = $('chart-mode').value,
    width = Math.max(280, $('history-chart').clientWidth),
    height = 105,
    left = 28,
    right = 8,
    top = 6,
    bottom = 22,
    chartW = width - left - right,
    chartH = height - top - bottom;
  const max = Math.max(
    1,
    ...bins.flatMap((bin) => (mode === 'growth' ? [bin.total] : [bin.studies, bin.errors])),
  );
  const plot = svg('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label':
      mode === 'growth'
        ? 'Nombre cumulé des objets actuellement liés, selon leur date de création, sur 24 heures.'
        : 'Premières études et erreurs par heure, sur 24 heures.',
  });
  for (const fraction of [0, 0.5, 1]) {
    const y = top + chartH * (1 - fraction);
    plot.append(svg('line', { x1: left, y1: y, x2: width - right, y2: y, class: 'grid-line' }));
    const label = svg('text', { x: left - 5, y: y + 3, 'text-anchor': 'end', class: 'axis-label' });
    label.textContent = Math.round(max * fraction);
    plot.append(label);
  }
  const x = (i) => left + (i / (bins.length - 1)) * chartW,
    y = (value) => top + chartH * (1 - value / max);
  if (mode === 'growth') {
    const path = bins
      .map((bin, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(bin.total).toFixed(1)}`)
      .join(' ');
    plot.append(
      svg('path', {
        d: `${path} L${x(23)},${top + chartH} L${x(0)},${top + chartH} Z`,
        fill: '#71d8a9',
        'fill-opacity': '.08',
      }),
      svg('path', { d: path, fill: 'none', stroke: '#8de3b9', 'stroke-width': '2' }),
    );
    for (const i of [0, 6, 12, 18, 23]) {
      const point = svg('circle', { cx: x(i), cy: y(bins[i].total), r: 2.5, fill: '#a3ebc6' }),
        title = svg('title');
      title.textContent = `${new Date(bins[i].at).toLocaleString('fr-FR')} : ${bins[i].total} objets`;
      point.append(title);
      plot.append(point);
    }
  } else {
    const band = chartW / 24;
    bins.forEach((bin, i) => {
      for (const [key, color, offset] of [
        ['studies', '#82ddb3', 0],
        ['errors', '#e6a58c', 0.4],
      ]) {
        const bar = svg('rect', {
            x: left + i * band + band * offset,
            y: y(bin[key]),
            width: Math.max(1, band * 0.32),
            height: (chartH * bin[key]) / max,
            fill: color,
            rx: 1,
          }),
          title = svg('title');
        title.textContent = `${new Date(bin.at).toLocaleString('fr-FR')} : ${bin[key]} ${key === 'studies' ? 'premières études' : 'erreurs'}`;
        bar.append(title);
        plot.append(bar);
      }
    });
  }
  for (const i of [0, 6, 12, 18, 23]) {
    const label = svg('text', {
      x: x(i),
      y: height - 3,
      'text-anchor': i === 0 ? 'start' : i === 23 ? 'end' : 'middle',
      class: 'axis-label',
    });
    label.textContent = new Date(bins[i].at).toLocaleTimeString('fr-FR', { hour: '2-digit' });
    plot.append(label);
  }
  $('history-chart').replaceChildren(plot);
  const studies = bins.reduce((sum, bin) => sum + bin.studies, 0),
    errors = bins.reduce((sum, bin) => sum + bin.errors, 0);
  $('history-caption').textContent =
    mode === 'growth'
      ? `${bins.reduce((sum, bin) => sum + bin.created, 0)} objets créés dans les dernières 24 h · Graphe actuellement lié.`
      : `Vert : ${studies} premières études · Ambre : ${errors} erreurs dans le journal conservé.`;
  const table = el('table'),
    head = el('thead'),
    tr = el('tr');
  for (const name of ['Heure', 'Ajouts', 'Cumul', 'Études', 'Erreurs']) {
    const th = el('th', name);
    th.scope = 'col';
    tr.append(th);
  }
  head.append(tr);
  const body = el('tbody');
  for (const bin of bins) {
    const row = el('tr');
    for (const value of [
      new Date(bin.at).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      bin.created,
      bin.total,
      bin.studies,
      bin.errors,
    ])
      row.append(el('td', value));
    body.append(row);
  }
  table.append(head, body);
  $('history-table').replaceChildren(table);
}
function renderTable() {
  if (!snapshot) return;
  const nodes = filteredNodes();
  nodes.sort((a, b) =>
    sort === 'recent'
      ? b.updated_at.localeCompare(a.updated_at)
      : sort === 'dependencies'
        ? (index.children.get(b.id)?.length || 0) - (index.children.get(a.id)?.length || 0)
        : sort === 'status'
          ? stateNames[a.status].localeCompare(stateNames[b.status], 'fr')
          : a.name.localeCompare(b.name, 'fr'),
  );
  const pages = Math.max(1, Math.ceil(nodes.length / 40));
  page = Math.max(0, Math.min(page, pages - 1));
  $('objects-body').replaceChildren(
    ...nodes.slice(page * 40, (page + 1) * 40).map((node) => {
      const row = decorateFamily(
        el('tr', undefined, node.id === selected ? 'selected' : ''),
        node.kind,
      );
      const name = el('td'),
        button = el('button', `${pins.includes(node.id) ? 'Épinglé · ' : ''}${node.name}`);
      button.onclick = () => select(node.id);
      name.append(button);
      const status = el('td'),
        tag = el('span', stateNames[node.status], `tag ${node.status}`);
      status.append(tag);
      const kindCell = el('td');
      kindCell.append(familyBadge(node.kind));
      row.append(
        name,
        kindCell,
        status,
        el('td', index.children.get(node.id)?.length || 0),
        el(
          'td',
          node.evidence === 'documente'
            ? 'Extrait retrouvé'
            : node.evidence === 'catalogue'
              ? 'Catalogue V1'
              : 'Hypothèse IA',
        ),
      );
      return row;
    }),
  );
  $('list-empty').hidden = nodes.length > 0;
  $('page-count').textContent = `Page ${page + 1} / ${pages} · ${nodes.length} objets`;
  $('prev-page').disabled = page === 0;
  $('next-page').disabled = page >= pages - 1;
  renderVisibleCount();
}
function renderJournal() {
  if (!snapshot) return;
  const all = analytics?.events || snapshot.events,
    level = $('log-level').value;
  const visible = all.filter(
    (event) =>
      (level === 'all' || event.level === level) &&
      (!logReason || errorCategory(event.message) === logReason) &&
      (!filters.query || normalize(event.message).includes(normalize(filters.query))),
  );
  $('events').replaceChildren(
    ...visible.slice(0, 200).map((event) => {
      const line = el('li', undefined, event.level),
        date = el('time', time(event.created_at));
      date.dateTime = event.created_at;
      const content = el('div', event.message);
      if (event.node && index.byId.has(event.node)) {
        const button = el('button', index.byId.get(event.node).name);
        button.onclick = () => select(event.node);
        content.append(button);
      }
      line.append(date, content);
      return line;
    }),
  );
  if (!visible.length) $('events').append(el('li', 'Aucun événement correspondant.'));
  const reasons = summarize(snapshot).reasons;
  $('blocker-summary').replaceChildren(
    ...Object.entries(reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => {
        const button = el('button', `${reason} · ${count}`);
        button.setAttribute('aria-pressed', String(logReason === reason));
        button.onclick = () => {
          logReason = logReason === reason ? null : reason;
          $('log-level').value = 'all';
          renderJournal();
        };
        return button;
      }),
  );
}
function disclosure(key, title) {
  const d = el('details', undefined, 'disclosure');
  d.dataset.key = key;
  d.append(el('summary', title));
  return d;
}
async function renderDetail() {
  const id = selected;
  if (!snapshot) return;
  if (!id) {
    $('detail').replaceChildren(
      el('h2', 'Aucun objet sélectionné'),
      el('p', 'Cliquez sur un objet pour explorer ses besoins et ses liens.', 'muted'),
    );
    return;
  }
  const data = await api('/api/node?id=' + encodeURIComponent(id));
  if (selected !== id) return;
  const signature = JSON.stringify([data, index.children.get(id), index.parents.get(id)]);
  if (signature === lastDetail) return;
  const open = new Set(
    [...$('detail').querySelectorAll('details[open]')].map((d) => d.dataset.key),
  );
  const scroll = $('detail').closest('.inspector').scrollTop;
  lastDetail = signature;
  const body = $('detail');
  body.replaceChildren();
  const heading = decorateFamily(el('div', undefined, 'object-heading'), data.kind);
  heading.append(familyBadge(data.kind), el('h2', data.name));
  const tags = el('div', undefined, 'tags');
  tags.append(
    el('span', stateNames[data.status], `tag ${data.status}`),
    el(
      'span',
      data.evidence === 'documente'
        ? 'Extrait retrouvé'
        : data.evidence === 'catalogue'
          ? 'Catalogue V1 provisoire'
          : 'Hypothèse IA',
      `tag ${data.evidence === 'documente' ? 'documented' : ''}`,
    ),
  );
  heading.append(tags);
  body.append(heading);
  if (data.last_error)
    body.append(
      el(
        'p',
        `${data.status === 'blocked' ? 'Blocage' : 'Dernière difficulté'} : ${data.last_error}`,
        'warning-text',
      ),
    );
  const meta = el('div', undefined, 'detail-meta');
  for (const [value, label] of [
    [index.children.get(id)?.length || 0, 'besoins directs'],
    [index.parents.get(id)?.length || 0, 'objets qui l’utilisent'],
  ]) {
    const item = el('div');
    item.append(el('strong', value), el('span', label));
    meta.append(item);
  }
  body.append(meta);
  const actions = el('div', undefined, 'detail-actions'),
    branch = el('button', 'Explorer cette branche');
  branch.onclick = () => {
    $('scope').value = 'branch';
    switchView('map');
    updateGraph(true);
  };
  actions.append(branch);
  if (['done', 'blocked'].includes(data.status)) {
    const retry = el('button', 'Réétudier cet objet');
    retry.onclick = () => action('/api/retry', { id });
    actions.append(retry);
  }
  body.append(actions);
  if (data.summary) {
    if (data.summary.length > 300) {
      const description = disclosure('description', 'Description de la proposition');
      description.append(el('p', data.summary));
      body.append(description);
    } else body.append(el('p', data.summary));
  }
  if (['machine', 'tool'].includes(data.kind))
    body.append(
      el('p', 'Installation réutilisable : ses composants servent à la construire.', 'muted'),
    );
  const needs = index.children.get(id) || [];
  for (const [relation, title] of [
    ['ingredient', 'Ingrédients et composants'],
    ['machine', 'Machines et outils'],
    ['energy', 'Énergie nécessaire'],
    ['knowledge', 'Savoirs et services'],
  ]) {
    const group = needs.filter((edge) => edge.relation === relation);
    if (!group.length) continue;
    body.append(el('h3', `${title} · ${group.length}`));
    const list = el('ul', undefined, 'dependencies');
    for (const edge of group) {
      const node = index.byId.get(edge.child);
      if (!node) continue;
      const item = decorateFamily(el('li'), node.kind),
        button = el('button');
      button.className = 'typed-link';
      button.append(
        el('span', node.name),
        el(
          'small',
          edge.quantity ? `${edge.quantity} ${edge.unit || ''}` : stateNames[node.status],
        ),
      );
      button.onclick = () => select(node.id);
      item.append(button);
      if (edge.note) {
        const note = disclosure('edge-' + edge.child + '-' + relation, 'Détail du besoin');
        note.append(el('p', edge.note));
        item.append(note);
      }
      list.append(item);
    }
    body.append(list);
  }
  if (!needs.length)
    body.append(
      el(
        'p',
        data.status === 'raw'
          ? 'Ressource de départ du catalogue. Son extraction industrielle n’est pas modélisée.'
          : data.status === 'pending' || data.status === 'processing'
            ? 'Les besoins seront ajoutés après l’étude de cet objet.'
            : 'Aucun besoin direct enregistré. Cela ne prouve pas que cet objet est réalisable.',
        'muted',
      ),
    );
  const parents = index.parents.get(id) || [];
  if (parents.length) {
    const used = disclosure('parents', `Utilisé par · ${parents.length}`),
      list = el('ul', undefined, 'dependencies');
    for (const edge of parents) {
      const node = index.byId.get(edge.parent),
        item = el('li'),
        button = el('button', node?.name || edge.parent);
      button.onclick = () => select(edge.parent);
      item.append(button);
      list.append(item);
    }
    used.append(list);
    body.append(used);
  }
  if (data.process) {
    const process = disclosure('process', 'Procédé proposé');
    process.append(el('p', data.process));
    body.append(process);
  }
  if (data.review) {
    const review = JSON.parse(data.review),
      section = disclosure('review', 'Relecture et incertitudes');
    section.append(el('p', review.comment));
    if (review.missing.length)
      section.append(el('p', 'À approfondir : ' + review.missing.join(' ; ')));
    const last = data.proposals[0] && JSON.parse(data.proposals[0].data);
    if (last?.uncertainties?.length)
      section.append(el('p', 'Incertitudes : ' + last.uncertainties.join(' ; ')));
    body.append(section);
  }
  const docs = disclosure('sources', `Documents consultés · ${data.sources.length}`);
  if (data.sources.length) {
    for (const source of data.sources) {
      const block = el('div', undefined, 'source'),
        link = el('a', source.title);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const excerpt = el('details');
      excerpt.dataset.key = 'source-' + source.id;
      excerpt.append(el('summary', 'Lire l’extrait enregistré'), el('blockquote', source.excerpt));
      block.append(
        link,
        excerpt,
        el(
          'p',
          source.license +
            ' Consulté le ' +
            new Date(source.fetched_at).toLocaleDateString('fr-FR') +
            '.',
          'credit',
        ),
      );
      docs.append(block);
    }
    docs.append(
      el(
        'p',
        'Une source consultée ou un extrait retrouvé ne valide pas la recette complète.',
        'muted',
      ),
    );
  } else docs.append(el('p', 'Aucun document enregistré pour cette proposition.', 'muted'));
  body.append(docs);
  if (data.proposals.length) {
    const versions = disclosure('versions', `Propositions récentes · ${data.proposals.length}`);
    for (const version of data.proposals) {
      const item = el('div', undefined, 'history-version'),
        date = el('time', new Date(version.created_at).toLocaleString('fr-FR'));
      date.dateTime = version.created_at;
      item.append(date);
      if (version.worker_id)
        item.append(el('p', version.worker_id.replace('chercheur-', 'Chercheur '), 'muted'));
      item.append(el('p', JSON.parse(version.data).summary));
      versions.append(item);
    }
    body.append(versions);
  }
  body.append(
    el(
      'p',
      'Dernière modification : ' + new Date(data.updated_at).toLocaleString('fr-FR'),
      'muted',
    ),
  );
  for (const d of body.querySelectorAll('details')) if (open.has(d.dataset.key)) d.open = true;
  $('detail').closest('.inspector').scrollTop = scroll;
  renderPin();
}
async function loadAnalytics(force = false) {
  if (analyticsFetching || (!force && Date.now() - analyticsAt < 20000)) return;
  analyticsFetching = true;
  const expected = root;
  try {
    const data = await api('/api/analytics');
    if (root === expected) {
      analytics = data;
      analyticsAt = Date.now();
      renderHistory();
      renderJournal();
    }
  } catch (error) {
    $('history-caption').textContent = 'Historique indisponible : ' + error.message;
  } finally {
    analyticsFetching = false;
  }
}
async function refresh() {
  if (document.visibilityState === 'hidden') {
    queued = true;
    return;
  }
  if (refreshing) {
    queued = true;
    return;
  }
  refreshing = true;
  try {
    const next = await api('/api/state'),
      changed = next.root !== root;
    snapshot = next;
    index = indexGraph(snapshot);
    root = snapshot.root;
    if (changed) {
      stopReplay();
      let linked = null;
      try {
        linked = new URLSearchParams(location.hash.slice(1)).get('objet');
      } catch {}
      selected = index.byId.has(linked) ? linked : root;
      scopeAnchor = null;
      history = [];
      collapsed.clear();
      lastDetail = '';
      analytics = null;
      analyticsAt = 0;
    }
    if (selected && !index.byId.has(selected)) selected = root;
    if (follow && snapshot.engine.current && snapshot.engine.current !== selected) {
      selected = snapshot.engine.current;
      $('scope').value = 'neighbors';
      lastDetail = '';
    }
    $('phase').textContent = snapshot.engine.phase;
    $('run-label').textContent = snapshot.engine.busy
      ? `${snapshot.engine.workers?.filter((worker) => worker.busy).length || 1} / ${snapshot.engine.workerCount || 1} chercheurs occupés`
      : snapshot.engine.running
        ? 'Moteur actif'
        : 'En pause';
    $('running-dot').classList.toggle('running', snapshot.engine.running);
    $('start').disabled = snapshot.engine.running;
    $('pause').disabled = !snapshot.engine.running;
    $('goal-save').disabled = snapshot.engine.running || snapshot.engine.busy;
    $('current').disabled = !snapshot.engine.current;
    $('current-name').textContent =
      index.byId.get(snapshot.engine.current)?.name || 'Aucune tâche active';
    $('current-name').title = $('current-name').textContent;
    $('page-title').textContent = snapshot.goal;
    if (document.activeElement !== $('goal')) $('goal').value = snapshot.goal;
    if (!$('settings-form').contains(document.activeElement)) {
      $('interval').value = snapshot.engine.interval;
      $('maxNodes').value = snapshot.engine.maxNodes;
      $('maxDepth').value = snapshot.engine.maxDepth;
      $('workerCount').value = snapshot.engine.workerCount || 1;
    }
    $('workerCount').disabled = snapshot.engine.running || snapshot.engine.busy;
    $('online').checked = snapshot.engine.online;
    $('database').textContent = 'Base SQLite : ' + snapshot.database;
    $('updated-at').textContent = 'Actualisé à ' + time(Date.now());
    renderStats();
    renderResearchers();
    updateGraph(changed);
    renderBreadcrumb();
    renderTable();
    renderJournal();
    renderPin();
    await renderDetail();
    loadAnalytics(changed);
  } catch (error) {
    message('Connexion au laboratoire impossible : ' + error.message);
  } finally {
    refreshing = false;
    if (queued) {
      queued = false;
      refresh();
    }
  }
}
const stream = new EventSource('/api/events');
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && replay) {
    cancelAnimationFrame(replayFrame);
    replayFrame = null;
    replay.last = null;
  }
  if (document.visibilityState === 'visible' && replay?.playing && replayFrame === null) {
    replay.last = null;
    replayFrame = requestAnimationFrame(animateReplay);
  }
  if (document.visibilityState === 'visible') refresh();
});
window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    $('search').focus();
    $('search').scrollIntoView({ block: 'center' });
  }
});
stream.onopen = () => {
  $('connection').textContent = 'En direct';
};
stream.onmessage = () => refresh();
stream.onerror = () => {
  $('connection').textContent = 'Reconnexion…';
};
setInterval(refresh, 15000);
new ResizeObserver(() => renderHistory()).observe($('history-chart'));
applyInsights();
switchView(view);
refresh();
function renderResearchers() {
  const workers = snapshot.engine.workers || [
    {
      id: 'chercheur-1',
      label: 'Chercheur 1',
      busy: snapshot.engine.busy,
      current: snapshot.engine.current,
      phase: snapshot.engine.phase,
    },
  ];
  $('researchers').replaceChildren(
    ...workers.map((worker) => {
      const card = el('article', undefined, 'researcher'),
        header = el('div', undefined, 'researcher-heading');
      card.dataset.worker = worker.id;
      header.append(
        el('strong', worker.label),
        el(
          'span',
          worker.busy
            ? 'En cours'
            : snapshot.engine.running
              ? 'Disponible / en attente'
              : 'En pause',
          worker.busy ? 'tag processing' : 'tag pending',
        ),
      );
      card.append(
        header,
        el('h2', index.byId.get(worker.current)?.name || 'Attend une tâche'),
        el('p', worker.phase, 'researcher-phase'),
      );
      if (worker.branchName)
        card.append(el('p', 'Branche : ' + worker.branchName, 'researcher-branch'));
      const footer = el('div', undefined, 'researcher-footer');
      if (worker.processed !== undefined)
        footer.append(
          el('span', `${worker.processed} études · ${worker.errors} erreurs (session)`),
        );
      const duration = el(
        'span',
        worker.startedAt
          ? Math.round((Date.now() - Date.parse(worker.startedAt)) / 1000) + ' s'
          : worker.lastSeconds !== null && worker.lastSeconds !== undefined
            ? 'Dernière étude : ' + worker.lastSeconds.toFixed(1) + ' s'
            : '',
      );
      duration.dataset.startedAt = worker.startedAt || '';
      footer.append(duration);
      const button = el('button', 'Voir l’objet', 'text-button');
      button.disabled = !worker.current;
      button.onclick = () => {
        switchView('map');
        $('scope').value = 'neighbors';
        select(worker.current);
      };
      footer.append(button);
      card.append(footer);
      return card;
    }),
  );
  if (snapshot.engine.inferenceNote)
    $('researchers').append(el('p', snapshot.engine.inferenceNote, 'researcher-note'));
}
setInterval(() => {
  if (document.visibilityState === 'hidden') return;
  for (const element of document.querySelectorAll('[data-started-at]'))
    if (element.dataset.startedAt)
      element.textContent =
        Math.max(0, Math.round((Date.now() - Date.parse(element.dataset.startedAt)) / 1000)) + ' s';
}, 1000);

import {
  kindNames,
  stateNames,
  layeredLayout,
  kindStyles,
  statusStyles,
  displayLinks,
  selectionFocus,
} from './data.js';
const palette = (node) => (kindStyles[node.kind] || kindStyles.component).accent;
export class GraphView {
  constructor(canvas, mini, tooltip, { select, clear, toggle, onZoom, onLinks } = {}) {
    this.canvas = canvas;
    this.mini = mini;
    this.tooltip = tooltip;
    this.context = canvas.getContext('2d');
    this.miniContext = mini.getContext('2d');
    this.callbacks = { select, clear, toggle, onZoom, onLinks };
    this.camera = { x: 30, y: 70, scale: 1 };
    this.positions = [];
    this.edges = [];
    this.selected = null;
    this.drag = null;
    this.hover = null;
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const r = canvas.getBoundingClientRect();
        this.zoom(
          event.deltaY < 0 ? 1.12 : 1 / 1.12,
          event.clientX - r.left,
          event.clientY - r.top,
        );
      },
      { passive: false },
    );
    canvas.onpointerdown = (event) => {
      this.autoFit = false;
      this.drag = {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
      };
      canvas.setPointerCapture(event.pointerId);
      this.tooltip.hidden = true;
    };
    canvas.onpointermove = (event) => {
      if (this.drag) {
        this.camera.x += event.clientX - this.drag.x;
        this.camera.y += event.clientY - this.drag.y;
        this.drag.x = event.clientX;
        this.drag.y = event.clientY;
        this.draw();
        return;
      }
      const node = this.hit(event);
      canvas.style.cursor = node ? 'pointer' : 'grab';
      this.hover = node?.id || null;
      if (node) {
        const r = canvas.getBoundingClientRect();
        this.tooltip.textContent = `${node.name} · ${kindNames[node.kind]} · ${stateNames[node.status]}`;
        this.tooltip.style.left = `${Math.max(10, Math.min(r.width - 280, event.clientX - r.left + 14))}px`;
        this.tooltip.style.top = `${Math.max(10, event.clientY - r.top - 48)}px`;
        this.tooltip.hidden = false;
      } else this.tooltip.hidden = true;
    };
    canvas.onpointerup = (event) => {
      if (
        this.drag &&
        Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY) < 5
      ) {
        const node = this.hit(event);
        if (node) {
          const r = canvas.getBoundingClientRect(),
            worldX = (event.clientX - r.left - this.camera.x) / this.camera.scale;
          if (
            worldX > node.x + node.width - 35 &&
            (this.fullIndex.children.get(node.id) || []).length
          )
            this.callbacks.toggle?.(node.id);
          else this.callbacks.select?.(node.id);
        } else this.callbacks.clear?.();
      }
      this.drag = null;
    };
    canvas.onpointercancel = () => {
      this.drag = null;
    };
    canvas.onpointerleave = () => {
      this.tooltip.hidden = true;
    };
    canvas.onkeydown = (event) => {
      if (
        [
          '+',
          '=',
          '-',
          'Home',
          'Escape',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
        ].includes(event.key)
      )
        event.preventDefault();
      if (event.key === 'Escape') this.callbacks.clear?.();
      else if (event.key === 'Home') this.fit();
      else if (['+', '='].includes(event.key)) this.zoom(1.2);
      else if (event.key === '-') this.zoom(1 / 1.2);
      else {
        this.autoFit = false;
        this.camera.x += event.key === 'ArrowLeft' ? 60 : event.key === 'ArrowRight' ? -60 : 0;
        this.camera.y += event.key === 'ArrowUp' ? 60 : event.key === 'ArrowDown' ? -60 : 0;
        this.draw();
      }
    };
    mini.onclick = (event) => {
      if (!this.miniTransform) return;
      this.autoFit = false;
      const rect = mini.getBoundingClientRect(),
        { scale, x, y } = this.miniTransform;
      const wx = (event.clientX - rect.left - x) / scale,
        wy = (event.clientY - rect.top - y) / scale;
      this.camera.x = canvas.clientWidth / 2 - wx * this.camera.scale;
      this.camera.y = canvas.clientHeight / 2 - wy * this.camera.scale;
      this.draw();
    };
  }
  resize() {
    const viewport = { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const resized =
      this.viewport &&
      (this.viewport.width !== viewport.width || this.viewport.height !== viewport.height);
    for (const [canvas, context] of [
      [this.canvas, this.context],
      [this.mini, this.miniContext],
    ]) {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    if (viewport.width > 0 && viewport.height > 0) this.viewport = viewport;
    if (
      (resized || this.pendingFit) &&
      viewport.width > 0 &&
      viewport.height > 0 &&
      this.positions.length
    )
      this.fit();
    else this.draw();
  }
  setData(
    graph,
    index,
    selected,
    { fit = false, collapsed = new Set(), colorMode = 'kind', linkMode = 'light' } = {},
  ) {
    const topology = JSON.stringify([
      graph.root,
      graph.nodes.map((n) => [n.id, n.name]),
      graph.edges.map((e) => [e.parent, e.child, e.relation]),
    ]);
    const appearance = JSON.stringify([
      selected,
      colorMode,
      linkMode,
      [...collapsed],
      graph.hits ? [...graph.hits] : null,
      graph.nodes.map((n) => [n.status, n.kind, n.evidence]),
    ]);
    this.fullIndex = index;
    if (!fit && topology === this.topology && appearance === this.appearance) return;
    const previous = this.positions.find((node) => node.id === selected);
    this.selected = selected;
    this.edges = graph.edges;
    this.hits = graph.hits;
    this.collapsed = collapsed;
    this.colorMode = colorMode;
    if (topology !== this.topology) {
      this.positions = layeredLayout(graph);
      this.cachedBounds = null;
    } else {
      const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
      this.positions = this.positions.map((position) => ({
        ...position,
        ...nodes.get(position.id),
      }));
    }
    this.topology = topology;
    this.appearance = appearance;
    this.renderEdges = displayLinks(graph.edges, selected, index, linkMode);
    this.renderEdgeSet = new Set(this.renderEdges);
    this.focus = selectionFocus(index, selected, graph.root);
    this.callbacks?.onLinks?.(this.renderEdges.length, graph.edges.length);
    this.byId = new Map(this.positions.map((node) => [node.id, node]));
    const next = this.byId.get(selected);
    if (fit || this.autoFit || !this.initialized) {
      this.initialized = true;
      this.fit();
    } else {
      if (previous && next) {
        this.camera.x += (previous.x - next.x) * this.camera.scale;
        this.camera.y += (previous.y - next.y) * this.camera.scale;
      }
      this.draw();
    }
  }
  bounds() {
    return (this.cachedBounds ||= {
      width: Math.max(1, ...this.positions.map((n) => n.x + n.width)),
      height: Math.max(1, ...this.positions.map((n) => n.y + n.height)),
    });
  }
  fit() {
    this.autoFit = true;
    if (!this.positions.length) return;
    if (this.canvas.clientWidth <= 0 || this.canvas.clientHeight <= 0) {
      this.pendingFit = true;
      return;
    }
    this.pendingFit = false;
    const b = this.bounds(),
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    this.camera.scale = Math.max(
      0.015,
      Math.min(1.1, (w - 80) / (b.width + 20), (h - 70) / (b.height + 20)),
    );
    this.camera.x = (w - b.width * this.camera.scale) / 2;
    this.camera.y = (h - b.height * this.camera.scale) / 2;
    this.draw();
  }
  center(id) {
    const node = this.byId.get(id);
    if (!node) return;
    this.autoFit = false;
    this.camera.scale = Math.max(0.9, this.camera.scale);
    this.camera.x = this.canvas.clientWidth / 2 - (node.x + node.width / 2) * this.camera.scale;
    this.camera.y = this.canvas.clientHeight / 2 - (node.y + node.height / 2) * this.camera.scale;
    this.draw();
  }
  zoom(factor, x = this.canvas.clientWidth / 2, y = this.canvas.clientHeight / 2) {
    this.autoFit = false;
    const next = Math.max(0.015, Math.min(2.5, this.camera.scale * factor)),
      ratio = next / this.camera.scale;
    this.camera.x = x - (x - this.camera.x) * ratio;
    this.camera.y = y - (y - this.camera.y) * ratio;
    this.camera.scale = next;
    this.draw();
  }
  hit(event) {
    const r = this.canvas.getBoundingClientRect(),
      x = (event.clientX - r.left - this.camera.x) / this.camera.scale,
      y = (event.clientY - r.top - this.camera.y) / this.camera.scale;
    return this.positions.find(
      (node) =>
        this.nodeOpacity(node.id) > 0 &&
        x >= node.x &&
        x <= node.x + node.width &&
        y >= node.y &&
        y <= node.y + node.height,
    );
  }
  textFit(text, width) {
    const c = this.context;
    if (c.measureText(text).width <= width) return text;
    while (text.length && c.measureText(text + '…').width > width) text = text.slice(0, -1);
    return text + '…';
  }
  nameLines(name, width) {
    const words = name.split(' '),
      lines = [''];
    for (const [wordIndex, word] of words.entries()) {
      const i = lines.length - 1;
      if (this.context.measureText(`${lines[i]} ${word}`.trim()).width > width && lines[i]) {
        if (lines.length === 2) {
          lines[1] = this.textFit(
            `${lines[1]} ${word} ${words.slice(wordIndex + 1).join(' ')}`,
            width,
          );
          break;
        }
        lines.push(word);
      } else lines[i] = `${lines[i]} ${word}`.trim();
    }
    return lines.map((line) => this.textFit(line, width));
  }
  draw() {
    if (this.frame != null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.drawNow();
    });
  }
  drawNow() {
    const c = this.context,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#21302c';
    for (let x = ((this.camera.x % 28) + 28) % 28; x < w; x += 28)
      for (let y = ((this.camera.y % 28) + 28) % 28; y < h; y += 28) c.fillRect(x, y, 1, 1);
    if (!this.fullIndex) return;
    if (this.replay && this.autoFit) this.frameReplay();
    c.save();
    c.translate(this.camera.x, this.camera.y);
    c.scale(this.camera.scale, this.camera.scale);
    const left = -this.camera.x / this.camera.scale,
      top = -this.camera.y / this.camera.scale,
      right = left + w / this.camera.scale,
      bottom = top + h / this.camera.scale;
    const detailed = this.camera.scale > 0.22;
    for (const edge of this.replay ? this.edges : this.renderEdges || this.edges) {
      const a = this.byId.get(edge.parent),
        b = this.byId.get(edge.child);
      if (!a || !b) continue;
      const birth = this.replay
        ? Math.max(
            this.replay.births.get(a.id) ?? Infinity,
            this.replay.births.get(b.id) ?? Infinity,
          )
        : 0;
      if (this.replay && birth > this.replay.progress) continue;
      const age = this.replay
        ? (this.replay.progress - birth) * this.replay.duration * 1000
        : Infinity;
      if (this.replay && age > 650 && !this.renderEdgeSet.has(edge)) continue;
      // Les courbes qui passent entièrement hors écran ne sont pas tracées.
      if (
        Math.max(a.x + a.width, b.x + b.width) + 80 < left ||
        Math.min(a.x, b.x) - 80 > right ||
        Math.max(a.y + a.height, b.y + b.height) < top ||
        Math.min(a.y, b.y) > bottom
      )
        continue;
      const highlight = edge.parent === this.selected || edge.child === this.selected;
      const related = !this.focus || (this.focus.has(edge.parent) && this.focus.has(edge.child));
      c.globalAlpha = (highlight ? 0.95 : 0.28) * (related ? 1 : 0.12);
      c.strokeStyle = palette(b);
      if (this.replay && age < 600 && !this.replay.reduced) c.globalAlpha = 0.9;
      c.lineWidth = (highlight ? 1.6 : 0.65) / Math.max(0.3, this.camera.scale);
      c.setLineDash(detailed && edge.relation !== 'ingredient' ? [6, 5] : []);
      const x = a.x + a.width,
        y = a.y + a.height / 2,
        ex = b.x,
        ey = b.y + b.height / 2;
      c.beginPath();
      c.moveTo(x, y);
      const bend = Math.max(40, (ex - x) / 2);
      if (this.replay && age < 450 && !this.replay.reduced) {
        const length = Math.hypot(ex - x, ey - y) * 1.5 + 80;
        c.setLineDash([length, length]);
        c.lineDashOffset = (1 - Math.min(1, age / 450)) * length;
      }
      c.bezierCurveTo(x + bend, y, ex - bend, ey, ex, ey);
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;
      if (detailed || highlight) {
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.moveTo(ex, ey);
        c.lineTo(ex - 7, ey - 4);
        c.lineTo(ex - 7, ey + 4);
        c.fill();
      }
    }
    // À distance, les objets deviennent des cellules colorées, tracées par lot.
    // Aucun texte minuscule ni trois chemins arrondis par objet.
    if (!detailed) {
      const batches = new Map();
      for (const node of this.positions) {
        if (!this.nodeOpacity(node.id)) continue;
        if (
          node.x + node.width < left ||
          node.x > right ||
          node.y + node.height < top ||
          node.y > bottom
        )
          continue;
        const style =
          this.colorMode === 'status' ? statusStyles[node.status] : kindStyles[node.kind];
        const color = style?.border || palette(node);
        const alpha =
          (this.replay ? Math.ceil(this.nodeOpacity(node.id) * 5) / 5 : this.nodeOpacity(node.id)) *
          0.95;
        const key = `${color}:${alpha}`;
        if (!batches.has(key)) batches.set(key, { color, alpha, nodes: [] });
        batches.get(key).nodes.push(node);
      }
      c.globalAlpha = 0.95;
      for (const { color, alpha, nodes } of batches.values()) {
        c.globalAlpha = alpha;
        c.fillStyle = color;
        c.beginPath();
        for (const node of nodes) c.rect(node.x, node.y + 5, node.width, node.height - 10);
        c.fill();
      }
      const selected = this.byId.get(this.selected);
      if (selected) {
        c.globalAlpha = 1;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.5 / this.camera.scale;
        c.strokeRect(selected.x, selected.y + 5, selected.width, selected.height - 10);
      }
    }
    if (detailed)
      for (const node of this.positions) {
        if (!this.nodeOpacity(node.id)) continue;
        if (
          node.x + node.width < left ||
          node.x > right ||
          node.y + node.height < top ||
          node.y > bottom
        )
          continue;
        const selected = node.id === this.selected,
          match = !this.hits || this.hits.has(node.id);
        c.globalAlpha = this.nodeOpacity(node.id) * (match ? 1 : 0.68);
        const family = kindStyles[node.kind] || kindStyles.component;
        const style = this.colorMode === 'status' ? statusStyles[node.status] || family : family;
        c.fillStyle = style.fill;
        c.strokeStyle = selected ? '#ffffff' : style.border;
        c.lineWidth = selected ? 3.2 : 1.7;
        c.beginPath();
        c.roundRect(node.x, node.y, node.width, node.height, 6);
        c.fill();
        c.stroke();
        c.fillStyle = style.header;
        c.beginPath();
        c.roundRect(node.x + 1, node.y + 1, node.width - 2, 24, [5, 5, 0, 0]);
        c.fill();
        if (this.camera.scale > 0.19) {
          c.fillStyle = style.accent;
          c.font = '700 11px Segoe UI,sans-serif';
          c.fillText(
            (kindNames[node.kind] || node.kind).toLocaleUpperCase('fr-FR'),
            node.x + 13,
            node.y + 17,
          );
          c.fillStyle = '#f4f6ff';
          c.font = '600 16px Segoe UI,sans-serif';
          const lines = this.nameLines(node.name, node.width - 54);
          lines.forEach((line, i) => c.fillText(line, node.x + 13, node.y + 43 + i * 17));
          c.font = '10px Segoe UI,sans-serif';
          const state = statusStyles[node.status] || statusStyles.pending;
          c.fillStyle = state.accent;
          c.beginPath();
          c.arc(node.x + 16, node.y + 74, 3, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#e1eafa';
          c.fillText(
            this.replay ? 'Découverte enregistrée' : stateNames[node.status] || node.status,
            node.x + 24,
            node.y + 77,
          );
          if (node.status === 'blocked') {
            c.font = '700 11px Segoe UI,sans-serif';
            c.fillStyle = '#ffd0c1';
            c.fillText('!', node.x + node.width - 16, node.y + 17);
          }
          if (node.evidence === 'documente') {
            c.fillStyle = '#8de1c3';
            c.fillRect(node.x + node.width - 15, node.y + 65, 5, 5);
          }
          const count = (this.fullIndex.children.get(node.id) || []).length;
          if (count) {
            c.fillStyle = style.header;
            c.beginPath();
            c.roundRect(node.x + node.width - 32, node.y + 28, 24, 24, 4);
            c.fill();
            c.fillStyle = style.accent;
            c.font = '12px Segoe UI,sans-serif';
            c.fillText(
              this.collapsed.has(node.id) ? `+${count}` : '−',
              node.x + node.width - 28,
              node.y + 44,
              19,
            );
          }
        }
      }
    if (this.replay && !this.replay.reduced) {
      let count = 0;
      for (let i = this.positions.length - 1; i >= 0 && count < 32; i--) {
        const node = this.positions[i];
        const age =
          (this.replay.progress - (this.replay.births.get(node.id) ?? Infinity)) *
          this.replay.duration *
          1000;
        if (age < 0 || age > 650) continue;
        count++;
        c.globalAlpha = 1 - age / 650;
        c.strokeStyle = '#e7fff7';
        c.lineWidth = 1.4 / this.camera.scale;
        c.strokeRect(node.x - 3, node.y - 3, node.width + 6, node.height + 6);
      }
    }
    c.restore();
    c.globalAlpha = 1;
    this.callbacks.onZoom?.(Math.round(this.camera.scale * 100));
    this.drawMini();
  }
  nodeOpacity(id) {
    if (this.replay) {
      const age =
        (this.replay.progress - (this.replay.births.get(id) ?? Infinity)) *
        this.replay.duration *
        1000;
      if (age < 0) return 0;
      return this.replay.reduced ? 1 : Math.min(1, 0.2 + age / 300);
    }
    return !this.focus || this.focus.has(id) ? 1 : 0.16;
  }
  setReplay(state) {
    this.replay = state;
    this.draw();
  }
  frameReplay() {
    const nodes = this.positions.filter((n) => this.nodeOpacity(n.id) > 0);
    if (!nodes.length || !this.canvas.clientWidth || !this.canvas.clientHeight) return;
    const minX = Math.min(...nodes.map((n) => n.x)),
      minY = Math.min(...nodes.map((n) => n.y));
    const width = Math.max(...nodes.map((n) => n.x + n.width)) - minX;
    const height = Math.max(...nodes.map((n) => n.y + n.height)) - minY;
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    const scale = Math.max(0.015, Math.min(1.1, (w - 80) / (width + 20), (h - 70) / (height + 20)));
    const mix = this.replay.jump || this.replay.reduced || this.replay.progress === 1 ? 1 : 0.16;
    for (const [key, value] of Object.entries({
      scale,
      x: (w - width * scale) / 2 - minX * scale,
      y: (h - height * scale) / 2 - minY * scale,
    }))
      this.camera[key] += (value - this.camera[key]) * mix;
    this.replay.jump = false;
  }
  drawMini() {
    const c = this.miniContext,
      w = this.mini.clientWidth,
      h = this.mini.clientHeight;
    c.clearRect(0, 0, w, h);
    if (!this.positions.length) return;
    const b = this.bounds(),
      scale = Math.min((w - 14) / b.width, (h - 14) / b.height),
      x = (w - b.width * scale) / 2,
      y = (h - b.height * scale) / 2;
    this.miniTransform = { scale, x, y };
    c.fillStyle = '#749b86';
    for (const n of this.positions) {
      if (!this.nodeOpacity(n.id)) continue;
      c.globalAlpha = this.nodeOpacity(n.id);
      c.fillStyle =
        n.id === this.selected
          ? '#ffffff'
          : this.colorMode === 'status'
            ? statusStyles[n.status]?.accent || palette(n)
            : palette(n);
      c.fillRect(
        x + n.x * scale,
        y + n.y * scale,
        Math.max(1, n.width * scale),
        Math.max(1, n.height * scale),
      );
    }
    c.globalAlpha = 1;
    const vx = x - (this.camera.x / this.camera.scale) * scale,
      vy = y - (this.camera.y / this.camera.scale) * scale,
      vw = (this.canvas.clientWidth / this.camera.scale) * scale,
      vh = (this.canvas.clientHeight / this.camera.scale) * scale;
    c.strokeStyle = '#d1ede0';
    c.lineWidth = 1;
    c.strokeRect(vx, vy, vw, vh);
  }
  exportPNG() {
    this.drawNow();
    this.canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = 'reset-graphe.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
}

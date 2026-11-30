import type { Board, Special, Tile } from './types';
import { gemSvg } from '../ui/gems';

/**
 * Общая скорость анимаций доски: 1.3 — переходы заметно мягче базовых.
 * Множитель применяется к темпу целиком, поэтому CSS и таймеры JS
 * остаются синхронными при любой скорости.
 */
const BASE_PACE = 1.3;

export class BoardView {
  private root: HTMLElement;
  private w: number;
  private h: number;
  private cellLayer: HTMLElement;
  private tileLayer: HTMLElement;
  private fxLayer: HTMLElement;
  private fxSeq = 0;
  /** Темп анимаций: длительности CSS и паузы JS считаются от одного числа. */
  private motion = BASE_PACE;
  private activeFx: HTMLElement[] = [];
  private cellEls: HTMLElement[] = [];
  private tiles = new Map<number, HTMLElement>();
  private byIndex: (HTMLElement | null)[] = [];
  private selectedIndex = -1;
  private chains: number[] = [];
  private boxes: number[] = [];

  constructor(root: HTMLElement, w: number, h: number) {
    this.root = root;
    this.w = w;
    this.h = h;
    root.style.setProperty('--w', String(w));
    root.style.setProperty('--h', String(h));
    root.innerHTML = '';

    this.cellLayer = document.createElement('div');
    this.cellLayer.className = 'cell-layer';
    for (let i = 0; i < w * h; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      this.cellLayer.appendChild(cell);
      this.cellEls.push(cell);
    }
    root.appendChild(this.cellLayer);

    this.tileLayer = document.createElement('div');
    this.tileLayer.className = 'tile-layer';
    root.appendChild(this.tileLayer);

    this.fxLayer = document.createElement('div');
    this.fxLayer.className = 'fx-layer';
    root.appendChild(this.fxLayer);

    root.style.setProperty('--motion', String(BASE_PACE));
  }

  /**
   * Задать темп анимаций: 1 — обычный, меньше — быстрее (салют).
   * CSS-длительности масштабируются тем же --motion, поэтому эффекты
   * доигрывают до конца, а не обрываются таймером на середине.
   */
  setPace(pace: number): number {
    this.motion = Math.min(1.4, Math.max(0.45, pace)) * BASE_PACE;
    this.root.style.setProperty('--motion', this.motion.toFixed(3));
    return this.motion;
  }

  /** Длительность в миллисекундах с учётом темпа. */
  private ms(base: number): number {
    return Math.round(base * this.motion);
  }
  setJelly(layers: number[]) {
    for (let i = 0; i < this.cellEls.length; i++) {
      const el = this.cellEls[i];
      const value = layers[i] ?? 0;
      el.classList.toggle('jelly-1', value === 1);
      el.classList.toggle('jelly-2', value >= 2);
    }
  }

  setObstacles(chains: number[], boxes: number[]) {
    this.chains = chains.slice();
    this.boxes = boxes.slice();

    for (let i = 0; i < this.cellEls.length; i++) {
      const cell = this.cellEls[i];
      const hasBox = (boxes[i] ?? 0) > 0;
      const boxEl = cell.querySelector<HTMLElement>('.box');

      if (hasBox && !boxEl) {
        const el = document.createElement('div');
        el.className = 'box';
        cell.appendChild(el);
      } else if (!hasBox && boxEl) {
        boxEl.classList.add('box-break');
        setTimeout(() => boxEl.remove(), this.ms(320));
      }

      this.byIndex[i]?.classList.toggle('chained', (chains[i] ?? 0) > 0);
    }
  }

  hitObstacles(chainHits: number[], boxHits: number[]) {
    for (const idx of boxHits) {
      const el = this.cellEls[idx]?.querySelector<HTMLElement>('.box');
      el?.classList.add('hit');
    }
    for (const idx of chainHits) {
      const el = this.byIndex[idx];
      el?.classList.add('chain-hit');
      setTimeout(() => el?.classList.remove('chain-hit'), this.ms(300));
    }
  }

  private makeTile(tile: Tile): HTMLElement {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.color = String(tile.color);
    el.dataset.special = tile.special;

    const gem = document.createElement('div');
    gem.className = 'gem';
    if (tile.special === 'rainbow') {
      gem.innerHTML = '<div class="rainbow-core"></div>';
    } else {
      gem.innerHTML = gemSvg(tile.color);
    }
    el.appendChild(gem);

    if (tile.special === 'row') {
      const badge = document.createElement('span');
      badge.className = 'gem-badge';
      badge.textContent = '↔';
      el.appendChild(badge);
    } else if (tile.special === 'col') {
      const badge = document.createElement('span');
      badge.className = 'gem-badge';
      badge.textContent = '↕';
      el.appendChild(badge);
    } else if (tile.special === 'bomb') {
      const badge = document.createElement('span');
      badge.className = 'gem-badge bomb';
      badge.textContent = '✹';
      el.appendChild(badge);
    }

    return el;
  }

  render(board: Board) {
    const seen = new Set<number>();
    this.byIndex = new Array<HTMLElement | null>(board.cells.length).fill(null);
    const fresh: HTMLElement[] = [];

    for (let idx = 0; idx < board.cells.length; idx++) {
      const tile = board.cells[idx];
      if (!tile) continue;
      seen.add(tile.id);

      let el = this.tiles.get(tile.id);
      if (!el) {
        const x = idx % this.w;
        const y = Math.floor(idx / this.w);
        el = this.makeTile(tile);
        // старт над доской — дальше камень «падает» на своё место
        el.style.transform = `translate(${x * 100}%, ${(y - this.h) * 100}%)`;
        this.tileLayer.appendChild(el);
        fresh.push(el);
      } else if (el.classList.contains('clearing')) {
        // камень вернулся на доску (например, после отмены хода) — снимаем
        // остатки анимации, иначе он навсегда останется уменьшенным
        el.classList.remove('clearing');
      }

      this.byIndex[idx] = el;
      this.tiles.set(tile.id, el);
    }

    // один общий reflow на всю пачку новых камней вместо пересчёта
    // раскладки на каждый камень — иначе доска заметно дёргается
    if (fresh.length > 0) void this.tileLayer.offsetWidth;

    for (let idx = 0; idx < board.cells.length; idx++) {
      const tile = board.cells[idx];
      if (!tile) continue;
      const el = this.tiles.get(tile.id);
      if (!el) continue;
      const x = idx % this.w;
      const y = Math.floor(idx / this.w);
      el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
      el.dataset.special = tile.special;
      el.classList.toggle('chained', (this.chains[idx] ?? 0) > 0);
    }

    for (const [id, el] of [...this.tiles]) {
      if (seen.has(id)) continue;
      el.classList.add('gone');
      this.tiles.delete(id);
      setTimeout(() => el.remove(), this.ms(240));
    }

    if (this.selectedIndex >= 0) this.byIndex[this.selectedIndex]?.classList.add('selected');
    this.clearHint();
  }

  flashClear(indices: number[]) {
    for (const idx of indices) this.byIndex[idx]?.classList.add('clearing');
  }

  /**
   * Взрыв спецкамня: разноцветные молнии по ряду/столбцу или во все стороны
   * для бомбы. Эффект живёт сам по себе и не трогает камни на доске.
   */
  blast(index: number, special: Special) {
    if (index < 0 || (special !== 'row' && special !== 'col' && special !== 'bomb')) return;
    const key = `${special}:${index}`;
    // тот же взрыв уже играет — не плодим дубли молний поверх друг друга
    if (this.fxLayer.querySelector(`[data-fx="${key}"]`)) return;
    const { w, h } = this;
    const x = index % w;
    const y = Math.floor(index / w);
    const id = `fx${this.fxSeq++}`;
    const el = document.createElement('div');
    el.dataset.fx = key;

    if (special === 'row' || special === 'col') {
      const horizontal = special === 'row';
      el.className = `blast line ${horizontal ? 'row' : 'col'}`;
      el.style.left = horizontal ? '0' : `${(x / w) * 100}%`;
      el.style.top = horizontal ? `${(y / h) * 100}%` : '0';
      el.style.width = horizontal ? '100%' : `${100 / w}%`;
      el.style.height = horizontal ? `${100 / h}%` : '100%';
      const points = horizontal ? this.linePoints('h') : this.linePoints('v');
      el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>${this.lightningGradient(id, !horizontal)}</defs>
        <polyline class="bolt" pathLength="1" points="${points}" stroke="url(#${id})" />
        <polyline class="bolt core" pathLength="1" points="${points}" />
      </svg><span class="blast-flash"></span>`;
    } else {
      const x0 = Math.max(0, x - 1);
      const y0 = Math.max(0, y - 1);
      el.className = 'blast bomb';
      el.style.left = `${(x0 / w) * 100}%`;
      el.style.top = `${(y0 / h) * 100}%`;
      el.style.width = `${((Math.min(w, x + 2) - x0) / w) * 100}%`;
      el.style.height = `${((Math.min(h, y + 2) - y0) / h) * 100}%`;
      const palette = ['#ff5470', '#ffb347', '#ffe66d', '#69f0a0', '#57c7ff', '#b487ff'];
      let bolts = '';
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35;
        const points = this.boltPoints(angle, 60);
        bolts += `<polyline class="bolt" pathLength="1" points="${points}" stroke="${palette[i % palette.length]}" />`;
      }
      el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        ${bolts}
        <polyline class="bolt core wide" pathLength="1" points="${this.boltPoints(Math.random() * Math.PI * 2, 46)}" />
      </svg><span class="blast-ring"></span><span class="blast-flash"></span>`;
    }

    this.fxLayer.appendChild(el);
    this.activeFx.push(el);
    // ограничиваем число одновременных молний: десятки SVG с фильтрами
    // роняют частоту кадров и анимации начинают «залипать»
    while (this.activeFx.length > 9) this.activeFx.shift()?.remove();

    setTimeout(() => {
      el.remove();
      const i = this.activeFx.indexOf(el);
      if (i >= 0) this.activeFx.splice(i, 1);
    }, this.ms(700));
  }

  /** Ломаная от края до края клетки поперёк ряда/столбца. */
  private linePoints(axis: 'h' | 'v'): string {
    const points: string[] = [];
    const segments = 8;
    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * 100;
      const drift = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 34;
      points.push(axis === 'h' ? `${t},${50 + drift}` : `${50 + drift},${t}`);
    }
    return points.join(' ');
  }

  /** Ломаная-молния из центра вбок под углом (viewBox 0..100). */
  private boltPoints(angle: number, reach: number): string {
    const points: string[] = [];
    const segments = 5;
    for (let i = 0; i <= segments; i++) {
      const ratio = i / segments;
      const swing = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 0.3;
      const x = 50 + Math.cos(angle + swing) * reach * ratio;
      const y = 50 + Math.sin(angle + swing) * reach * ratio;
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return points.join(' ');
  }

  /** Радужный градиент для штриха молнии. */
  private lightningGradient(id: string, vertical: boolean): string {
    const colors = ['#ff5470', '#ffb347', '#ffe66d', '#69f0a0', '#57c7ff', '#b487ff'];
    const stops = colors
      .map((color, i) => `<stop offset="${((i / (colors.length - 1)) * 100).toFixed(0)}%" stop-color="${color}" />`)
      .join('');
    return `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops}</linearGradient>`;
  }

  shake(indices: number[]) {
    for (const idx of indices) {
      const el = this.byIndex[idx];
      if (!el) continue;
      el.classList.add('shake');
      setTimeout(() => el.classList.remove('shake'), this.ms(340));
    }
  }

  /**
   * Подсветить камни хода и держать подсветку до следующего действия игрока:
   * она не гаснет по таймеру и не сбрасывается от касания по доске.
   */
  hint(indices: number[], forecast = '') {
    this.clearHint();
    if (indices.length === 0) return;
    for (const idx of indices) {
      if (idx >= 0) this.byIndex[idx]?.classList.add('hint');
    }
    if (forecast) this.showForecast(indices, forecast);
  }

  /** Подпись с прогнозом очков над подсвеченным ходом. */
  private showForecast(indices: number[], text: string) {
    let sumX = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;
    for (const idx of indices) {
      if (idx < 0 || !this.byIndex[idx]) continue;
      const y = Math.floor(idx / this.w);
      sumX += idx % this.w;
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      count += 1;
    }
    if (count === 0) return;

    const x = sumX / count;
    const label = document.createElement('div');
    label.className = 'hint-forecast';
    label.textContent = text;
    label.style.left = `${Math.min(86, Math.max(14, ((x + 0.5) / this.w) * 100))}%`;
    if (minY <= 1) {
      // у верхнего края подпись уходит под камни, чтобы не обрезалась
      label.classList.add('below');
      label.style.top = `${((maxY + 1) / this.h) * 100}%`;
    } else {
      label.style.top = `${(minY / this.h) * 100}%`;
    }
    this.tileLayer.appendChild(label);
  }

  clearHint() {
    this.tileLayer.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint'));
    this.tileLayer.querySelectorAll('.hint-forecast').forEach((el) => el.remove());
  }

  select(index: number) {
    if (this.selectedIndex >= 0) this.byIndex[this.selectedIndex]?.classList.remove('selected');
    this.selectedIndex = index;
    if (index >= 0) this.byIndex[index]?.classList.add('selected');
  }

  indexFromEvent(event: PointerEvent): number {
    const rect = this.root.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * this.w);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * this.h);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return y * this.w + x;
  }
}

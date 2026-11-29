import type { Board, Tile } from './types';
import { gemSvg } from '../ui/gems';

export class BoardView {
  private root: HTMLElement;
  private w: number;
  private h: number;
  private cellLayer: HTMLElement;
  private tileLayer: HTMLElement;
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
        setTimeout(() => boxEl.remove(), 300);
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
      setTimeout(() => el?.classList.remove('chain-hit'), 260);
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

    for (let idx = 0; idx < board.cells.length; idx++) {
      const tile = board.cells[idx];
      if (!tile) continue;
      seen.add(tile.id);

      const x = idx % this.w;
      const y = Math.floor(idx / this.w);
      let el = this.tiles.get(tile.id);

      if (!el) {
        el = this.makeTile(tile);
        el.style.transform = `translate(${x * 100}%, ${(y - this.h) * 100}%)`;
        this.tileLayer.appendChild(el);
        void el.offsetWidth;
      }

      el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
      el.dataset.special = tile.special;
      el.classList.toggle('chained', (this.chains[idx] ?? 0) > 0);
      this.byIndex[idx] = el;
      this.tiles.set(tile.id, el);
    }

    for (const [id, el] of [...this.tiles]) {
      if (seen.has(id)) continue;
      el.classList.add('gone');
      this.tiles.delete(id);
      setTimeout(() => el.remove(), 240);
    }

    if (this.selectedIndex >= 0) this.byIndex[this.selectedIndex]?.classList.add('selected');
    this.clearHint();
  }

  flashClear(indices: number[]) {
    for (const idx of indices) this.byIndex[idx]?.classList.add('clearing');
  }

  shake(indices: number[]) {
    for (const idx of indices) {
      const el = this.byIndex[idx];
      if (!el) continue;
      el.classList.add('shake');
      setTimeout(() => el.classList.remove('shake'), 320);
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

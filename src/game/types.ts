export type Special = 'none' | 'row' | 'col' | 'bomb' | 'rainbow';

export interface Tile {
  id: number;
  color: number;
  special: Special;
}

export type Cell = Tile | null;

export interface Board {
  w: number;
  h: number;
  cells: Cell[];
}

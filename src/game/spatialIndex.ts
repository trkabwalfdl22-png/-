/**
 * Lightweight 2D Spatial Hash Grid (XZ plane)
 * Keeps obstacle collision and interactable proximity lookups O(1)
 * regardless of world size, NPC count, or vehicle density.
 */

export interface SpatialPointItem {
  x: number;
  z: number;
}

export class SpatialHash<T extends SpatialPointItem> {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, T[]>();

  constructor(cellSize = 64) {
    this.cellSize = cellSize;
  }

  private keyForCell(cx: number, cz: number): string {
    return `${cx}_${cz}`;
  }

  private cellCoord(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  insert(item: T): void {
    const key = this.keyForCell(this.cellCoord(item.x), this.cellCoord(item.z));
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    bucket.push(item);
  }

  insertMany(items: T[]): void {
    for (let i = 0; i < items.length; i++) {
      this.insert(items[i]);
    }
  }

  remove(item: T): void {
    const key = this.keyForCell(this.cellCoord(item.x), this.cellCoord(item.z));
    const bucket = this.buckets.get(key);
    if (!bucket) return;
    const idx = bucket.indexOf(item);
    if (idx !== -1) bucket.splice(idx, 1);
  }

  clear(): void {
    this.buckets.clear();
  }

  /** Appends all items within a square search radius into `out` (reusing caller buffer for zero GC). */
  queryRadius(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCx = this.cellCoord(x - radius);
    const maxCx = this.cellCoord(x + radius);
    const minCz = this.cellCoord(z - radius);
    const maxCz = this.cellCoord(z + radius);

    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets.get(this.keyForCell(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}

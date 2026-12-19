import type { BoxCollider, WorldCollision } from '../level/WorldCollision';

export interface GridPoint {
  x: number;
  z: number;
}

const CELL_SIZE = 0.5;
const MIN_X = -6.5;
const MAX_X = 18.5;
const MIN_Z = -17.5;
const MAX_Z = 3.5;
const AGENT_PAD = 0.22;

/**
 * 0.5m-resolution 2D walkability & line-of-sight grid derived from FloorFourCorridor
 * WorldCollision AABBs (corridor, stairwell landing, Apartment 4A, hiding alcoves).
 */
export class NavGrid {
  public readonly cols = Math.round((MAX_X - MIN_X) / CELL_SIZE);
  public readonly rows = Math.round((MAX_Z - MIN_Z) / CELL_SIZE);
  public readonly cellSize = CELL_SIZE;

  private readonly walkable: Uint8Array;
  private readonly opaque: Uint8Array;
  private readonly walkableIndices: number[] = [];

  // Pre-allocated A* scratch buffers for zero-GC pathfinding
  private readonly gScore: Float32Array;
  private readonly fScore: Float32Array;
  private readonly cameFrom: Int32Array;
  private readonly closed: Uint8Array;
  private readonly inOpen: Uint8Array;
  private readonly heap: Int32Array;

  constructor(collision: WorldCollision, seedWorld: GridPoint = { x: 0, z: 1.6 }) {
    const total = this.cols * this.rows;
    this.walkable = new Uint8Array(total);
    this.opaque = new Uint8Array(total);
    this.gScore = new Float32Array(total);
    this.fScore = new Float32Array(total);
    this.cameFrom = new Int32Array(total);
    this.closed = new Uint8Array(total);
    this.inOpen = new Uint8Array(total);
    this.heap = new Int32Array(total);

    this.buildFromCollision(collision.getBoxes(), seedWorld);
  }

  public rebuild(collision: WorldCollision, seedWorld: GridPoint = { x: 0, z: 1.6 }): void {
    this.buildFromCollision(collision.getBoxes(), seedWorld);
  }

  private buildFromCollision(boxes: readonly BoxCollider[], seedWorld: GridPoint): void {
    const total = this.cols * this.rows;
    this.walkable.fill(1);
    this.opaque.fill(0);

    for (let r = 0; r < this.rows; r += 1) {
      const cz = MIN_Z + (r + 0.5) * CELL_SIZE;
      for (let c = 0; c < this.cols; c += 1) {
        const cx = MIN_X + (c + 0.5) * CELL_SIZE;
        const idx = r * this.cols + c;

        for (let i = 0; i < boxes.length; i += 1) {
          const b = boxes[i];
          if (
            cx >= b.minX - AGENT_PAD &&
            cx <= b.maxX + AGENT_PAD &&
            cz >= b.minZ - AGENT_PAD &&
            cz <= b.maxZ + AGENT_PAD
          ) {
            this.walkable[idx] = 0;
          }
          if (
            b.tag === 'wall' &&
            cx >= b.minX &&
            cx <= b.maxX &&
            cz >= b.minZ &&
            cz <= b.maxZ
          ) {
            this.opaque[idx] = 1;
          }
        }
      }
    }

    // Flood-fill from seedWorld so exterior cells outside Floor 4 walls are marked unwalkable
    const seedCol = this.worldToCol(seedWorld.x);
    const seedRow = this.worldToRow(seedWorld.z);
    const seedIdx = seedRow * this.cols + seedCol;
    const reachable = new Uint8Array(total);

    if (this.walkable[seedIdx] === 1) {
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;
      queue[tail++] = seedIdx;
      reachable[seedIdx] = 1;

      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];

      while (head < tail) {
        const curr = queue[head++];
        const cc = curr % this.cols;
        const cr = (curr - cc) / this.cols;

        for (let d = 0; d < 4; d += 1) {
          const nc = cc + dirs[d][0];
          const nr = cr + dirs[d][1];
          if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
          const nIdx = nr * this.cols + nc;
          if (this.walkable[nIdx] === 1 && reachable[nIdx] === 0) {
            reachable[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }
      }
    }

    this.walkableIndices.length = 0;
    for (let i = 0; i < total; i += 1) {
      if (reachable[i] === 0) {
        this.walkable[i] = 0;
      } else {
        this.walkableIndices.push(i);
      }
    }
  }

  public worldToCol(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - MIN_X) / CELL_SIZE)));
  }

  public worldToRow(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z - MIN_Z) / CELL_SIZE)));
  }

  public cellToWorld(col: number, row: number): GridPoint {
    return {
      x: MIN_X + (col + 0.5) * CELL_SIZE,
      z: MIN_Z + (row + 0.5) * CELL_SIZE,
    };
  }

  public isWalkableCell(col: number, row: number): boolean {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
    return this.walkable[row * this.cols + col] === 1;
  }

  public isWalkableWorld(x: number, z: number): boolean {
    return this.isWalkableCell(this.worldToCol(x), this.worldToRow(z));
  }

  public findNearestWalkable(x: number, z: number): GridPoint {
    const startCol = this.worldToCol(x);
    const startRow = this.worldToRow(z);
    if (this.isWalkableCell(startCol, startRow)) {
      return this.cellToWorld(startCol, startRow);
    }

    let bestDistSq = Infinity;
    let bestPoint: GridPoint = { x: 0, z: 1.6 };
    for (let i = 0; i < this.walkableIndices.length; i += 1) {
      const idx = this.walkableIndices[i];
      const c = idx % this.cols;
      const r = (idx - c) / this.cols;
      const wx = MIN_X + (c + 0.5) * CELL_SIZE;
      const wz = MIN_Z + (r + 0.5) * CELL_SIZE;
      const dSq = (wx - x) * (wx - x) + (wz - z) * (wz - z);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestPoint = { x: wx, z: wz };
      }
    }
    return bestPoint;
  }

  /**
   * Returns true if the world position lies inside one of Floor 4's dark hiding alcoves.
   */
  public isInDarkAlcove(x: number, z: number): boolean {
    const inAlcove1 = x >= -2.35 && x <= -1.18 && z >= -12.35 && z <= -10.65;
    const inAlcove2 = x >= 6.55 && x <= 8.25 && z >= -17.15 && z <= -15.98;
    return inAlcove1 || inAlcove2;
  }

  /**
   * Fast 2D grid DDA line-of-sight check between two world XZ coordinates.
   */
  public hasLineOfSight(a: GridPoint, b: GridPoint): boolean {
    const x0 = (a.x - MIN_X) / CELL_SIZE;
    const z0 = (a.z - MIN_Z) / CELL_SIZE;
    const x1 = (b.x - MIN_X) / CELL_SIZE;
    const z1 = (b.z - MIN_Z) / CELL_SIZE;

    let cx = Math.floor(x0);
    let cz = Math.floor(z0);
    const endX = Math.floor(x1);
    const endZ = Math.floor(z1);

    const dx = x1 - x0;
    const dz = z1 - z0;

    const stepX = dx >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;

    const tDeltaX = Math.abs(dx) > 1e-6 ? Math.abs(1 / dx) : 1e9;
    const tDeltaZ = Math.abs(dz) > 1e-6 ? Math.abs(1 / dz) : 1e9;

    let tMaxX =
      Math.abs(dx) > 1e-6
        ? ((dx > 0 ? cx + 1 - x0 : x0 - cx) * tDeltaX)
        : 1e9;
    let tMaxZ =
      Math.abs(dz) > 1e-6
        ? ((dz > 0 ? cz + 1 - z0 : z0 - cz) * tDeltaZ)
        : 1e9;

    const maxSteps = this.cols + this.rows + 4;
    for (let step = 0; step < maxSteps; step += 1) {
      if (cx < 0 || cx >= this.cols || cz < 0 || cz >= this.rows) return false;
      if (this.opaque[cz * this.cols + cx] === 1) return false;
      if (cx === endX && cz === endZ) return true;

      if (tMaxX < tMaxZ) {
        tMaxX += tDeltaX;
        cx += stepX;
      } else {
        tMaxZ += tDeltaZ;
        cz += stepZ;
      }
    }

    return true;
  }

  /**
   * Fast A* pathfinding on the 0.5m grid with corner-cutting prevention and LOS smoothing.
   */
  public findPath(start: GridPoint, goal: GridPoint): GridPoint[] {
    const snappedStart = this.findNearestWalkable(start.x, start.z);
    const snappedGoal = this.findNearestWalkable(goal.x, goal.z);

    const sCol = this.worldToCol(snappedStart.x);
    const sRow = this.worldToRow(snappedStart.z);
    const gCol = this.worldToCol(snappedGoal.x);
    const gRow = this.worldToRow(snappedGoal.z);

    const startIdx = sRow * this.cols + sCol;
    const goalIdx = gRow * this.cols + gCol;
    if (startIdx === goalIdx) {
      return [snappedGoal];
    }

    this.gScore.fill(Infinity);
    this.fScore.fill(Infinity);
    this.cameFrom.fill(-1);
    this.closed.fill(0);
    this.inOpen.fill(0);

    let heapSize = 0;
    const pushHeap = (idx: number): void => {
      let i = heapSize++;
      this.heap[i] = idx;
      this.inOpen[idx] = 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (this.fScore[this.heap[parent]] <= this.fScore[this.heap[i]]) break;
        const tmp = this.heap[parent];
        this.heap[parent] = this.heap[i];
        this.heap[i] = tmp;
        i = parent;
      }
    };

    const popHeap = (): number => {
      const top = this.heap[0];
      this.inOpen[top] = 0;
      heapSize -= 1;
      if (heapSize > 0) {
        this.heap[0] = this.heap[heapSize];
        let i = 0;
        while (true) {
          const left = (i << 1) + 1;
          const right = left + 1;
          let smallest = i;
          if (left < heapSize && this.fScore[this.heap[left]] < this.fScore[this.heap[smallest]]) {
            smallest = left;
          }
          if (right < heapSize && this.fScore[this.heap[right]] < this.fScore[this.heap[smallest]]) {
            smallest = right;
          }
          if (smallest === i) break;
          const tmp = this.heap[i];
          this.heap[i] = this.heap[smallest];
          this.heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    this.gScore[startIdx] = 0;
    this.fScore[startIdx] = Math.hypot(gCol - sCol, gRow - sRow);
    pushHeap(startIdx);

    const neighbors = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];

    let found = false;
    while (heapSize > 0) {
      const curr = popHeap();
      if (curr === goalIdx) {
        found = true;
        break;
      }
      this.closed[curr] = 1;

      const cc = curr % this.cols;
      const cr = (curr - cc) / this.cols;

      for (let k = 0; k < 8; k += 1) {
        const dc = neighbors[k][0];
        const dr = neighbors[k][1];
        const cost = neighbors[k][2];
        const nc = cc + dc;
        const nr = cr + dr;

        if (!this.isWalkableCell(nc, nr)) continue;
        // Prevent diagonal corner cutting
        if (dc !== 0 && dr !== 0) {
          if (!this.isWalkableCell(cc + dc, cr) || !this.isWalkableCell(cc, cr + dr)) {
            continue;
          }
        }

        const nIdx = nr * this.cols + nc;
        if (this.closed[nIdx] === 1) continue;

        const tentativeG = this.gScore[curr] + cost;
        if (tentativeG < this.gScore[nIdx]) {
          this.cameFrom[nIdx] = curr;
          this.gScore[nIdx] = tentativeG;
          this.fScore[nIdx] = tentativeG + Math.hypot(gCol - nc, gRow - nr);
          if (this.inOpen[nIdx] === 0) {
            pushHeap(nIdx);
          }
        }
      }
    }

    if (!found) {
      return [snappedGoal];
    }

    const raw: GridPoint[] = [];
    let trace = goalIdx;
    while (trace !== -1 && trace !== startIdx) {
      const c = trace % this.cols;
      const r = (trace - c) / this.cols;
      raw.push(this.cellToWorld(c, r));
      trace = this.cameFrom[trace];
    }
    raw.reverse();

    if (raw.length <= 2) return raw;

    // Light waypoint thinning using LOS (only skip intermediate collinear/visible points)
    const smoothed: GridPoint[] = [];
    let anchor: GridPoint = snappedStart;
    let i = 0;
    while (i < raw.length) {
      let farthest = i;
      for (let j = i + 1; j < raw.length; j += 1) {
        if (this.hasLineOfSight(anchor, raw[j])) {
          farthest = j;
        } else {
          break;
        }
      }
      smoothed.push(raw[farthest]);
      anchor = raw[farthest];
      i = farthest + 1;
    }

    return smoothed;
  }
}

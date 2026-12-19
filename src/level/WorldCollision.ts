export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

/**
 * Lightweight 2D XZ circle-vs-AABB collision solver with smooth wall sliding
 * and iterative depenetration so the player never clips or snags on corners.
 */
export class WorldCollision {
  private readonly boxes: BoxCollider[] = [];

  public clear(): void {
    this.boxes.length = 0;
  }

  public addBox(minX: number, maxX: number, minZ: number, maxZ: number, tag?: string): void {
    this.boxes.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      tag,
    });
  }

  public addCentered(cx: number, cz: number, w: number, d: number, tag?: string): void {
    this.addBox(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, tag);
  }

  public addList(list: readonly BoxCollider[]): void {
    for (const b of list) {
      this.boxes.push(b);
    }
  }

  public removeByTag(tag: string): void {
    for (let i = this.boxes.length - 1; i >= 0; i -= 1) {
      if (this.boxes[i].tag === tag) {
        this.boxes.splice(i, 1);
      }
    }
  }

  public getBoxes(): readonly BoxCollider[] {
    return this.boxes;
  }

  public resolve(
    x: number,
    z: number,
    radius: number,
    out?: { x: number; z: number },
  ): { x: number; z: number } {
    let rx = x;
    let rz = z;
    const rSq = radius * radius;

    // 3 relaxation passes cleanly resolve corners and adjacent wall seams
    for (let iter = 0; iter < 3; iter += 1) {
      let moved = false;
      for (let i = 0; i < this.boxes.length; i += 1) {
        const b = this.boxes[i];
        const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < rSq) {
          moved = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            // Center lies inside box — push out along shallowest axis
            const toMinX = Math.abs(rx - b.minX);
            const toMaxX = Math.abs(b.maxX - rx);
            const toMinZ = Math.abs(rz - b.minZ);
            const toMaxZ = Math.abs(b.maxZ - rz);
            const minPen = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
            if (minPen === toMinX) rx = b.minX - radius;
            else if (minPen === toMaxX) rx = b.maxX + radius;
            else if (minPen === toMinZ) rz = b.minZ - radius;
            else rz = b.maxZ + radius;
          }
        }
      }
      if (!moved) break;
    }

    if (out) {
      out.x = rx;
      out.z = rz;
      return out;
    }
    return { x: rx, z: rz };
  }
}

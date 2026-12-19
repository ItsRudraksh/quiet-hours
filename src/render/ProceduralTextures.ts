import * as THREE from 'three/webgpu';

export interface TexturePair {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

export interface ProceduralTextureSet {
  concrete: TexturePair;
  institutionalGreen: TexturePair;
  linoleum: TexturePair;
  rustedMetal: TexturePair;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tileable 2D value noise using periodic integer grid coordinates so
 * CanvasTextures wrap seamlessly with RepeatWrapping.
 */
function createTileableNoise(gridSize: number, seed: number): (u: number, v: number) => number {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = rand();
  }

  const sample = (gx: number, gy: number): number => {
    const x = ((gx % gridSize) + gridSize) % gridSize;
    const y = ((gy % gridSize) + gridSize) % gridSize;
    return grid[y * gridSize + x];
  };

  return (u: number, v: number): number => {
    const x = u * gridSize;
    const y = v * gridSize;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const n00 = sample(x0, y0);
    const n10 = sample(x0 + 1, y0);
    const n01 = sample(x0, y0 + 1);
    const n11 = sample(x0 + 1, y0 + 1);

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

function fbm(
  u: number,
  v: number,
  octaves: Array<(u: number, v: number) => number>,
  weights: readonly number[],
): number {
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves.length; i += 1) {
    sum += octaves[i](u, v) * weights[i];
    norm += weights[i];
  }
  return norm > 0 ? sum / norm : 0.5;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for procedural texture.');
  }
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  disposables.push(tex);
  return tex;
}

/**
 * Multi-octave poured brutalist concrete with subtle form-tie dots,
 * formwork panel seams, aggregate pitting, and vertical water-stain grime.
 */
export function createBrutalistConcretePair(
  disposables: Array<{ dispose: () => void }>,
  options?: { size?: number; repeatX?: number; repeatY?: number; seed?: number },
): TexturePair {
  const size = Math.min(512, options?.size ?? 256);
  const repeatX = options?.repeatX ?? 2;
  const repeatY = options?.repeatY ?? 1;
  const seed = options?.seed ?? 14021984;
  const rand = mulberry32(seed);

  const oct1 = createTileableNoise(4, seed + 1);
  const oct2 = createTileableNoise(8, seed + 2);
  const oct3 = createTileableNoise(16, seed + 3);
  const oct4 = createTileableNoise(32, seed + 4);
  const octaves = [oct1, oct2, oct3, oct4];
  const weights = [0.46, 0.28, 0.16, 0.10];

  const [diffCanvas, dCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const diffImg = dCtx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const dd = diffImg.data;
  const bd = bumpImg.data;

  // Vertical water stain strength profile
  const stainCol = new Float32Array(size);
  for (let x = 0; x < size; x += 1) {
    const u = x / size;
    const n = oct2(u, 0.23) * 0.6 + oct3(u, 0.71) * 0.4;
    stainCol[x] = n > 0.56 ? (n - 0.56) * 2.1 : 0;
  }

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    // Formwork horizontal joint seam at top/middle
    const hSeam = y % (size >> 1) < 2 ? 1 : 0;
    const vBand = 1 - Math.abs(v - 0.5) * 0.08;

    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n = fbm(u, v, octaves, weights);
      const grain = (rand() - 0.5) * 14;
      const pit = rand() > 0.965 ? -28 : 0;
      const vSeam = x % (size >> 1) < 2 ? 1 : 0;
      const seam = hSeam || vSeam ? -18 : 0;

      // Top-down drip grime attenuation
      const dripLen = 0.25 + stainCol[x] * 0.65;
      const dripFactor = v < dripLen ? stainCol[x] * (1 - v / dripLen) : 0;
      const grime = -dripFactor * 36;

      // Subtle cool-warm concrete variation (never sinusoidal!)
      const warmShift = (oct1(u + 0.3, v + 0.6) - 0.5) * 12;
      const base = (118 + (n - 0.5) * 56) * vBand + grain + pit + seam + grime;

      dd[i] = Math.max(18, Math.min(205, base + warmShift * 0.5));
      dd[i + 1] = Math.max(18, Math.min(205, base + 2 + warmShift * 0.2));
      dd[i + 2] = Math.max(18, Math.min(205, base + 4 - warmShift * 0.3));
      dd[i + 3] = 255;

      const bv = Math.max(0, Math.min(255, 132 + (n - 0.5) * 68 + pit * 1.4 + seam * 2.2));
      bd[i] = bv;
      bd[i + 1] = bv;
      bd[i + 2] = bv;
      bd[i + 3] = 255;
    }
  }

  dCtx.putImageData(diffImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Subtle poured-concrete form-tie recessed dots (4x2 grid)
  const tieRadius = Math.max(2, Math.round(size * 0.011));
  const cols = [0.125, 0.375, 0.625, 0.875];
  const rows = [0.25, 0.75];
  for (const rx of cols) {
    for (const ry of rows) {
      const cx = rx * size;
      const cy = ry * size;

      // Rust/damp halo bleeding down slightly from form-tie
      const grad = dCtx.createLinearGradient(cx, cy, cx, cy + size * 0.12);
      grad.addColorStop(0, 'rgba(38, 34, 29, 0.26)');
      grad.addColorStop(1, 'rgba(38, 34, 29, 0)');
      dCtx.fillStyle = grad;
      dCtx.fillRect(cx - tieRadius, cy, tieRadius * 2, size * 0.12);

      // Recessed dot
      dCtx.fillStyle = 'rgba(28, 30, 32, 0.68)';
      dCtx.beginPath();
      dCtx.arc(cx, cy, tieRadius, 0, Math.PI * 2);
      dCtx.fill();

      bCtx.fillStyle = 'rgb(42, 42, 42)';
      bCtx.beginPath();
      bCtx.arc(cx, cy, tieRadius + 1, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Fine irregular vertical grime streaks
  for (let k = 0; k < 18; k += 1) {
    const sx = Math.floor(rand() * size);
    const sw = 1 + Math.floor(rand() * 4);
    const sh = Math.floor(size * (0.18 + rand() * 0.58));
    const grad = dCtx.createLinearGradient(sx, 0, sx, sh);
    grad.addColorStop(0, `rgba(22, 20, 17, ${(0.12 + rand() * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(22, 20, 17, 0)');
    dCtx.fillStyle = grad;
    dCtx.fillRect(sx, 0, sw, sh);
  }

  return {
    diffuse: finalizeTexture(diffCanvas, repeatX, repeatY, true, disposables),
    bump: finalizeTexture(bumpCanvas, repeatX, repeatY, false, disposables),
  };
}

/**
 * Peeling institutional sage-green dado paint over damp gray concrete.
 */
export function createInstitutionalGreenPair(
  disposables: Array<{ dispose: () => void }>,
  options?: { size?: number; repeatX?: number; repeatY?: number; seed?: number },
): TexturePair {
  const size = Math.min(512, options?.size ?? 256);
  const repeatX = options?.repeatX ?? 2;
  const repeatY = options?.repeatY ?? 1;
  const seed = options?.seed ?? 991420;
  const rand = mulberry32(seed);

  const oct1 = createTileableNoise(4, seed + 1);
  const oct2 = createTileableNoise(8, seed + 2);
  const oct3 = createTileableNoise(16, seed + 3);
  const oct4 = createTileableNoise(32, seed + 4);
  const octaves = [oct1, oct2, oct3, oct4];
  const weights = [0.45, 0.28, 0.17, 0.10];

  const [diffCanvas, dCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const diffImg = dCtx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const dd = diffImg.data;
  const bd = bumpImg.data;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n = fbm(u, v, octaves, weights);
      const mask = fbm(u + 0.17, v + 0.43, [oct2, oct3, oct4], [0.5, 0.3, 0.2]);
      const grain = (rand() - 0.5) * 10;

      // Paint peels away more near top and bottom edges
      const edgeWear = v > 0.78 ? (v - 0.78) * 1.4 : v < 0.14 ? (0.14 - v) * 1.2 : 0;
      const peeled = mask + edgeWear > 0.70;
      const peelEdge = !peeled && mask + edgeWear > 0.66;

      if (peeled) {
        const concrete = 88 + (n - 0.5) * 38 + grain;
        dd[i] = Math.max(20, Math.min(165, concrete));
        dd[i + 1] = Math.max(20, Math.min(165, concrete + 2));
        dd[i + 2] = Math.max(20, Math.min(165, concrete + 1));
        bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, 86 + (n - 0.5) * 42));
      } else {
        const r = 64 + (n - 0.5) * 28 + grain + (peelEdge ? 14 : 0);
        const g = 86 + (n - 0.5) * 34 + grain + (peelEdge ? 12 : 0);
        const b = 74 + (n - 0.5) * 26 + grain + (peelEdge ? 10 : 0);
        dd[i] = Math.max(18, Math.min(160, r));
        dd[i + 1] = Math.max(24, Math.min(175, g));
        dd[i + 2] = Math.max(20, Math.min(165, b));
        const bv = peelEdge ? 195 : 146 + (n - 0.5) * 24;
        bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, bv));
      }
      dd[i + 3] = 255;
      bd[i + 3] = 255;
    }
  }

  dCtx.putImageData(diffImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  return {
    diffuse: finalizeTexture(diffCanvas, repeatX, repeatY, true, disposables),
    bump: finalizeTexture(bumpCanvas, repeatX, repeatY, false, disposables),
  };
}

/**
 * Worn institutional linoleum tile floor with yellowed scuffs and dark grout seams.
 */
export function createLinoleumFloorPair(
  disposables: Array<{ dispose: () => void }>,
  options?: { size?: number; repeatX?: number; repeatY?: number; seed?: number },
): TexturePair {
  const size = Math.min(512, options?.size ?? 256);
  const repeatX = options?.repeatX ?? 4;
  const repeatY = options?.repeatY ?? 4;
  const seed = options?.seed ?? 773140;
  const rand = mulberry32(seed);

  const oct1 = createTileableNoise(6, seed + 1);
  const oct2 = createTileableNoise(14, seed + 2);
  const oct3 = createTileableNoise(28, seed + 3);
  const tiles = 4;
  const tilePx = size / tiles;

  const [diffCanvas, dCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const diffImg = dCtx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const dd = diffImg.data;
  const bd = bumpImg.data;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    const ty = Math.floor(y / tilePx);
    const localY = y % tilePx;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const tx = Math.floor(x / tilePx);
      const localX = x % tilePx;
      const i = (y * size + x) * 4;

      const isGrout = localX < 2 || localY < 2;
      const checker = (tx + ty) & 1;
      const tileTone = checker === 0 ? 74 : 60;
      const speckle = (oct1(u, v) - 0.5) * 20 + (oct2(u, v) - 0.5) * 16 + (oct3(u, v) - 0.5) * 14;
      const grime = oct1(u + 0.5, v + 0.25) > 0.64 ? -14 : 0;

      if (isGrout) {
        dd[i] = 24;
        dd[i + 1] = 24;
        dd[i + 2] = 23;
        bd[i] = bd[i + 1] = bd[i + 2] = 48;
      } else {
        const base = tileTone + speckle + grime + (rand() - 0.5) * 8;
        dd[i] = Math.max(16, Math.min(155, base + 4));
        dd[i + 1] = Math.max(16, Math.min(155, base + 3));
        dd[i + 2] = Math.max(14, Math.min(145, base - 2));
        const bv = 138 + (oct3(u, v) - 0.5) * 28;
        bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, bv));
      }
      dd[i + 3] = 255;
      bd[i + 3] = 255;
    }
  }

  dCtx.putImageData(diffImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Diagonal heel scuffs
  dCtx.strokeStyle = 'rgba(20, 18, 16, 0.25)';
  dCtx.lineWidth = 1.5;
  for (let k = 0; k < 22; k += 1) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 8 + rand() * 24;
    const ang = rand() * Math.PI * 2;
    dCtx.beginPath();
    dCtx.moveTo(x0, y0);
    dCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    dCtx.stroke();
  }

  return {
    diffuse: finalizeTexture(diffCanvas, repeatX, repeatY, true, disposables),
    bump: finalizeTexture(bumpCanvas, repeatX, repeatY, false, disposables),
  };
}

/**
 * Brushed painted industrial steel with oxidized rust patches.
 */
export function createRustedMetalPair(
  disposables: Array<{ dispose: () => void }>,
  options?: { size?: number; repeatX?: number; repeatY?: number; seed?: number },
): TexturePair {
  const size = Math.min(512, options?.size ?? 256);
  const repeatX = options?.repeatX ?? 1;
  const repeatY = options?.repeatY ?? 1;
  const seed = options?.seed ?? 550412;
  const rand = mulberry32(seed);

  const oct1 = createTileableNoise(4, seed + 1);
  const oct2 = createTileableNoise(8, seed + 2);
  const oct3 = createTileableNoise(16, seed + 3);
  const oct4 = createTileableNoise(32, seed + 4);
  const octaves = [oct1, oct2, oct3, oct4];
  const weights = [0.44, 0.28, 0.18, 0.10];

  const [diffCanvas, dCtx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);
  const diffImg = dCtx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const dd = diffImg.data;
  const bd = bumpImg.data;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    const streak = (oct2(0.15, v) - 0.5) * 14;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const i = (y * size + x) * 4;
      const n = fbm(u, v, octaves, weights);
      const rustMask = fbm(u + 0.37, v + 0.11, octaves, weights);
      const grain = (rand() - 0.5) * 10;

      if (rustMask > 0.62) {
        const rustIntensity = Math.min(1, (rustMask - 0.62) * 3.8);
        const r = 68 + rustIntensity * 54 + grain;
        const g = 52 + rustIntensity * 12 + grain * 0.6;
        const b = 42 - rustIntensity * 8 + grain * 0.5;
        dd[i] = Math.max(18, Math.min(155, r));
        dd[i + 1] = Math.max(14, Math.min(110, g));
        dd[i + 2] = Math.max(12, Math.min(90, b));
        const bv = 95 + (n - 0.5) * 65 - rustIntensity * 28;
        bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, bv));
      } else {
        const base = 58 + (n - 0.5) * 26 + streak * 0.5 + grain;
        dd[i] = Math.max(16, Math.min(130, base));
        dd[i + 1] = Math.max(18, Math.min(134, base + 4));
        dd[i + 2] = Math.max(20, Math.min(140, base + 8));
        const bv = 136 + (n - 0.5) * 26;
        bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, bv));
      }
      dd[i + 3] = 255;
      bd[i + 3] = 255;
    }
  }

  dCtx.putImageData(diffImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  return {
    diffuse: finalizeTexture(diffCanvas, repeatX, repeatY, true, disposables),
    bump: finalizeTexture(bumpCanvas, repeatX, repeatY, false, disposables),
  };
}

export function createProceduralTextureSet(): ProceduralTextureSet {
  const disposables: Array<{ dispose: () => void }> = [];
  return {
    concrete: createBrutalistConcretePair(disposables, { size: 256, repeatX: 2, repeatY: 1, seed: 14021984 }),
    institutionalGreen: createInstitutionalGreenPair(disposables, { size: 256, repeatX: 2, repeatY: 1, seed: 991420 }),
    linoleum: createLinoleumFloorPair(disposables, { size: 256, repeatX: 4, repeatY: 4, seed: 773140 }),
    rustedMetal: createRustedMetalPair(disposables, { size: 256, repeatX: 1, repeatY: 1, seed: 550412 }),
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}

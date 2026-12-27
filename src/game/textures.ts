import * as THREE from "three";

/* ------------------------------------------------------------------ */
/*  Seeded RNG + tileable value noise (CPU side)                       */
/* ------------------------------------------------------------------ */
export function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class ValueNoise {
  private vals: Float32Array;
  constructor(
    seed: number,
    private period = 64,
  ) {
    const rng = makeRng(seed);
    this.vals = new Float32Array(period * period);
    for (let i = 0; i < this.vals.length; i++) this.vals[i] = rng();
  }
  sample(x: number, y: number) {
    const p = this.period;
    const xi = Math.floor(x),
      yi = Math.floor(y);
    let fx = x - xi,
      fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p,
      y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p,
      y1 = (y0 + 1) % p;
    const v = this.vals;
    const a = v[y0 * p + x0],
      b = v[y0 * p + x1],
      c = v[y1 * p + x0],
      d = v[y1 * p + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  /** fbm over the unit square, tileable when freq is a divisor of period */
  fbm(u: number, v: number, freq: number, octaves: number, gain = 0.5) {
    let amp = 0.5,
      sum = 0,
      norm = 0,
      f = freq;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.sample(u * f, v * f);
      norm += amp;
      amp *= gain;
      f *= 2;
    }
    return sum / norm;
  }
}

const u8 = (n: number) => new Uint8ClampedArray(new ArrayBuffer(n));
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function makeCanvas(size: number) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean, repeat = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Green stores roughness and blue stores metallic reflectance on the same wear mask. */
export function createWearMap(seed: number, size = 256) {
  const noise = new ValueNoise(seed + 3, 64);
  const fine = new ValueNoise(seed + 7, 128);
  const streak = new ValueNoise(seed + 13, 64);
  const orm = u8(size * size * 4);
  const th = 0.7;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size,
        v = y / size;
      const blotch = noise.fbm(u, v, 3, 5, 0.55);
      const detail = fine.fbm(u, v, 24, 3);
      const drips = streak.fbm(u * 6, v * 0.6, 8, 3); // stretched vertically
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
      const m =
        blotch * 0.66 +
        detail * 0.21 +
        drips * 0.13 +
        smooth(0.86, 1, edge) * 0.11;
      const rust = smooth(th - 0.07, th + 0.045, m);
      const chromeMask = smooth(0.3, 0.18, blotch) * (1 - rust); // chrome panels where blotch is low
      const ro = 0.34 * (1 - chromeMask) + 0.1 * chromeMask;
      const roughness = ro * (1 - rust) + (0.85 + detail * 0.15) * rust;
      const metal = (0.95 - rust * 0.8) * (1 - chromeMask) + 1.0 * chromeMask;
      orm[i * 4] = 255;
      orm[i * 4 + 1] = clamp01(roughness) * 255;
      orm[i * 4 + 2] = clamp01(metal) * 255;
      orm[i * 4 + 3] = 255;
    }
  }
  const cvO = makeCanvas(size);
  cvO.getContext("2d")!.putImageData(new ImageData(orm, size, size), 0, 0);
  return toTexture(cvO, false);
}

/* ------------------------------------------------------------------ */
/*  Misc                                                               */
/* ------------------------------------------------------------------ */
export function createParticleTexture(size = 64) {
  const c = makeCanvas(size);
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.2, "rgba(255,255,255,0.65)");
  g.addColorStop(0.5, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Tileable RGBA noise used by the volumetric fog ray-march */
export function createFogNoiseTexture(size = 128) {
  const n1 = new ValueNoise(101, 16),
    n2 = new ValueNoise(202, 16),
    n3 = new ValueNoise(303, 16);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const i = (y * size + x) * 4;
      data[i] = n1.fbm(u, v, 4, 4) * 255;
      data[i + 1] = n2.fbm(u, v, 8, 3) * 255;
      data[i + 2] = n3.fbm(u, v, 2, 5) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

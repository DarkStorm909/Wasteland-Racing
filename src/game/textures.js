import * as THREE from 'three';

function hash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function heightToNormal(heightData, size, strength = 2.5) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
      const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
      const dz = 1.0;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const i = (y * size + x) * 4;
      img.data[i] = Math.floor((-dx / len * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.floor((-dy / len * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.floor((dz / len * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createProceduralTextures() {
  const size = 256;

  // 1. Procedural Sand (Noise + Wind Ripples)
  const sandColorC = makeCanvas(size);
  const sandCtx = sandColorC.getContext('2d');
  const sandImg = sandCtx.createImageData(size, size);
  const sandHeights = new Float32Array(size * size);

  const sandRoughC = makeCanvas(size);
  const sandRoughCtx = sandRoughC.getContext('2d');
  const sandRoughImg = sandRoughCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ny = y / size;
      const n = fbm(nx * 10, ny * 10, 4);
      const grain = hash(x * 1.7, y * 1.7) * 0.12;
      const ripple = Math.sin(ny * Math.PI * 16 + n * 5.0) * 0.5 + 0.5;
      const h = n * 0.65 + ripple * 0.25 + grain;
      sandHeights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      // Rich desert sand palette (not flat orange!)
      const r = Math.min(255, Math.floor(175 + h * 58));
      const g = Math.min(255, Math.floor(124 + h * 48));
      const b = Math.min(255, Math.floor(72 + h * 36));
      sandImg.data[idx] = r;
      sandImg.data[idx + 1] = g;
      sandImg.data[idx + 2] = b;
      sandImg.data[idx + 3] = 255;

      const rv = Math.floor(195 + (1 - ripple) * 55);
      sandRoughImg.data[idx] = rv;
      sandRoughImg.data[idx + 1] = rv;
      sandRoughImg.data[idx + 2] = rv;
      sandRoughImg.data[idx + 3] = 255;
    }
  }
  sandCtx.putImageData(sandImg, 0, 0);
  sandRoughCtx.putImageData(sandRoughImg, 0, 0);

  const sandMap = new THREE.CanvasTexture(sandColorC);
  sandMap.wrapS = sandMap.wrapT = THREE.RepeatWrapping;
  sandMap.repeat.set(36, 36);
  sandMap.colorSpace = THREE.SRGBColorSpace;

  const sandNormal = heightToNormal(sandHeights, size, 3.2);
  sandNormal.repeat.set(36, 36);

  const sandRough = new THREE.CanvasTexture(sandRoughC);
  sandRough.wrapS = sandRough.wrapT = THREE.RepeatWrapping;
  sandRough.repeat.set(36, 36);

  // 2. Cracked Boulder Texture + Normal + AO
  const rockC = makeCanvas(size);
  const rockCtx = rockC.getContext('2d');
  const rockImg = rockCtx.createImageData(size, size);
  const rockAO = makeCanvas(size);
  const rockAOCtx = rockAO.getContext('2d');
  const rockAOImg = rockAOCtx.createImageData(size, size);
  const rockHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ny = y / size;
      const base = fbm(nx * 6, ny * 6, 4);
      const ridge = 1.0 - Math.abs(fbm(nx * 12 + 3.1, ny * 12 + 1.7, 3) * 2.0 - 1.0);
      const crack = ridge > 0.86 ? (ridge - 0.86) * 5.0 : 0.0;
      const strata = Math.sin(ny * Math.PI * 10 + base * 2.5) * 0.1;
      const h = Math.max(0, Math.min(1, base + strata - crack * 0.65));
      rockHeights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const ao = Math.max(0.28, 1.0 - crack * 0.75);
      rockImg.data[idx] = Math.floor((112 + h * 72) * ao);
      rockImg.data[idx + 1] = Math.floor((76 + h * 48) * ao);
      rockImg.data[idx + 2] = Math.floor((54 + h * 34) * ao);
      rockImg.data[idx + 3] = 255;

      const aov = Math.floor(ao * 255);
      rockAOImg.data[idx] = aov;
      rockAOImg.data[idx + 1] = aov;
      rockAOImg.data[idx + 2] = aov;
      rockAOImg.data[idx + 3] = 255;
    }
  }
  rockCtx.putImageData(rockImg, 0, 0);
  rockAOCtx.putImageData(rockAOImg, 0, 0);

  const rockMap = new THREE.CanvasTexture(rockC);
  rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping;
  rockMap.colorSpace = THREE.SRGBColorSpace;
  const rockNormal = heightToNormal(rockHeights, size, 6.0);
  const rockAOMap = new THREE.CanvasTexture(rockAO);
  rockAOMap.wrapS = rockAOMap.wrapT = THREE.RepeatWrapping;

  // 3. Chrome vs Rust Roughness / Metalness split map for vehicles
  const metalRoughC = makeCanvas(size);
  const mrCtx = metalRoughC.getContext('2d');
  const mrImg = mrCtx.createImageData(size, size);
  const metalC = makeCanvas(size);
  const mCtx = metalC.getContext('2d');
  const mImg = mCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 8, (y / size) * 8, 4);
      const isRust = n > 0.58;
      const edge = Math.max(0, Math.min(1, (n - 0.52) / 0.12));
      const rough = Math.floor((0.18 + edge * 0.72) * 255);
      const metal = Math.floor((0.92 - edge * 0.65) * 255);
      const idx = (y * size + x) * 4;
      mrImg.data[idx] = mrImg.data[idx + 1] = mrImg.data[idx + 2] = rough;
      mrImg.data[idx + 3] = 255;
      mImg.data[idx] = mImg.data[idx + 1] = mImg.data[idx + 2] = metal;
      mImg.data[idx + 3] = 255;
    }
  }
  mrCtx.putImageData(mrImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  const carRoughMap = new THREE.CanvasTexture(metalRoughC);
  carRoughMap.wrapS = carRoughMap.wrapT = THREE.RepeatWrapping;
  const carMetalMap = new THREE.CanvasTexture(metalC);
  carMetalMap.wrapS = carMetalMap.wrapT = THREE.RepeatWrapping;

  // 4. Water Caustics texture
  const caustC = makeCanvas(size);
  const cCtx = caustC.getContext('2d');
  const cImg = cCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ny = y / size;
      const w1 = Math.sin(nx * Math.PI * 6 + fbm(nx * 4, ny * 4, 2) * 4);
      const w2 = Math.cos(ny * Math.PI * 6 + fbm(nx * 4 + 2, ny * 4 + 5, 2) * 4);
      const v = Math.pow(Math.max(0, 1 - Math.abs(w1 + w2) * 0.7), 3.0);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.floor(v * 140);
      cImg.data[idx + 1] = Math.floor(v * 235);
      cImg.data[idx + 2] = Math.floor(v * 255);
      cImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  const causticsMap = new THREE.CanvasTexture(caustC);
  causticsMap.wrapS = causticsMap.wrapT = THREE.RepeatWrapping;

  // 5. Soft Contact AO Shadow quad texture
  const aoC = makeCanvas(128);
  const aoCtx = aoC.getContext('2d');
  const grad = aoCtx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0.0)');
  aoCtx.fillStyle = grad;
  aoCtx.fillRect(0, 0, 128, 128);
  const contactAOMap = new THREE.CanvasTexture(aoC);

  // 6. Checkered Finish Line texture
  const chkC = makeCanvas(256);
  const chkCtx = chkC.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 256; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      chkCtx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#151515';
      chkCtx.fillRect(x, y, sq, sq);
    }
  }
  const checkerMap = new THREE.CanvasTexture(chkC);
  checkerMap.wrapS = checkerMap.wrapT = THREE.RepeatWrapping;
  checkerMap.repeat.set(4, 1);

  return {
    sandMap,
    sandNormal,
    sandRough,
    rockMap,
    rockNormal,
    rockAOMap,
    carRoughMap,
    carMetalMap,
    causticsMap,
    contactAOMap,
    checkerMap
  };
}

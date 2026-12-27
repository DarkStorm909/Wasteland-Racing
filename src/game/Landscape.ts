import * as THREE from "three";
import { makeRng } from "./textures";
import { glslNoise } from "./shaders";

const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
export const LAKE_Y = -0.65;
const STEP = 4;
const TILE = 256;
const PERIOD = 2048;
export const routeX = (s: number) =>
  29 * Math.sin(s * 0.0125) - 15 * Math.sin(s * 0.023);
export const routeAngle = (s: number) =>
  Math.atan(0.3625 * Math.cos(s * 0.0125) - 0.345 * Math.cos(s * 0.023));
export const sectorName = (level: number) =>
  [
    "Deadwater Basin",
    "Cinder Pass",
    "The Rust Quarter",
    "Blackstone Reach",
    "The Salt Divide",
  ][(level - 1) % 5];
export const localLakeZ = (z: number) =>
  THREE.MathUtils.euclideanModulo(-z + 700, PERIOD) - 700;
export function basinRadius(x: number, z: number) {
  const s = localLakeZ(z);
  const a = (x - 113 + 7 * Math.sin(s * 0.023)) / 78;
  const b = (s - 165) / 167;
  return (
    Math.sqrt(a * a + b * b) +
    0.038 * Math.sin(x * 0.061 + s * 0.08) +
    0.023 * Math.cos(s * 0.129)
  );
}
function field(x: number, z: number) {
  const s = -z;
  const lane = Math.abs(x - routeX(s));
  const upland = smooth(lane, 10, 92);
  const road =
    1.9 +
    1.2 * Math.sin(s * 0.014) +
    0.5 * Math.cos(s * 0.049) +
    0.08 * Math.sin(x * 0.3 + s * 0.18);
  const dune =
    5.8 +
    3.4 * Math.sin(x * 0.047 + s * 0.018) +
    3.7 * Math.sin(x * 0.025 - s * 0.035) +
    1.6 * Math.cos(x * 0.13 + s * 0.015);
  const radius = basinRadius(x, z);
  const height =
    road +
    dune * upland * smooth(radius, 1.05, 1.85) +
    Math.max(0, Math.abs(x) - 240) * 0.07;
  return THREE.MathUtils.lerp(
    LAKE_Y - 4.2 + Math.min(1, radius) ** 3 * 4.2,
    height,
    smooth(radius, 0.99, 1.23),
  );
}

// Barycentric interpolation uses the exact same triangles as the rendered terrain.
export function groundHeight(x: number, z: number) {
  const xx = Math.floor(x / STEP) * STEP,
    zz = Math.floor(z / STEP) * STEP;
  const a = (x - xx) / STEP,
    b = (z - zz) / STEP;
  const h10 = field(xx + STEP, zz),
    h01 = field(xx, zz + STEP);
  if (a + b < 1) return (1 - a - b) * field(xx, zz) + a * h10 + b * h01;
  return (
    (a + b - 1) * field(xx + STEP, zz + STEP) + (1 - a) * h01 + (1 - b) * h10
  );
}

const maps = new Map<string, THREE.Texture>();
const mapReady = new Map<string, Promise<void>>();
export function surfaceMap(name: string, color = true) {
  if (!maps.has(name)) {
    let loaded!: () => void;
    const pending = new Promise<void>((resolve) => {
      loaded = resolve;
    });
    mapReady.set(name, pending);
    const map = new THREE.TextureLoader().load(
      `/textures/${name}.jpg`,
      loaded,
      undefined,
      loaded,
    );
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.anisotropy = 8;
    maps.set(name, map);
  }
  return maps.get(name)!;
}

export async function prepareWorldAssets(progress: (n: number) => void) {
  const names = [
    "sand",
    "sand-normal",
    "sandstone",
    "sandstone-normal",
    "basin-panorama",
    "armor",
    "armor-normal",
  ];
  let finished = 0;
  await Promise.all(
    names.map(async (name) => {
      surfaceMap(name, !name.endsWith("-normal"));
      await mapReady.get(name);
      progress(++finished / names.length);
    }),
  );
}

function makeMesa(seed: number, radius: number, height: number) {
  const rng = makeRng(seed),
    count = 41;
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const points = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const r = 0.72 + 0.12 * Math.sin(a * 3 + seed) + rng() * 0.18;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.76, variation: rng() };
  });
  const rings = [
    [0, 1.4],
    [0.2, 1.04],
    [0.23, 1.06],
    [0.46, 0.86],
    [0.49, 0.93],
    [0.57, 0.8],
    [0.75, 0.76],
    [0.79, 0.79],
    [0.94, 0.68],
    [1, 0.64],
    [1.015, 0],
  ];
  rings.forEach(([h, r], j) => {
    for (let i = 0; i <= count; i++) {
      const p = points[i % count];
      positions.push(
        p.x * radius * r,
        height * h * (0.94 + p.variation * 0.06),
        p.z * radius * r,
      );
      uv.push((i / count) * radius * 0.4, h * height * 0.09);
      const v = 0.68 + 0.19 * p.variation + 0.08 * Math.sin(j * 3.6);
      colors.push(v, v * 0.91, v * 0.8);
      if (i < count && j < rings.length - 1) {
        const n = j * (count + 1) + i;
        indices.push(
          n,
          n + count + 1,
          n + 1,
          n + 1,
          n + count + 1,
          n + count + 2,
        );
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class Landscape {
  group = new THREE.Group();
  sandDetail = { value: 1 };
  material: THREE.MeshStandardMaterial;
  private tiles = new Map<number, THREE.Group>();
  private at = Infinity;
  private cliffMaterial: THREE.MeshStandardMaterial;
  private brushMaterial: THREE.MeshStandardMaterial;
  private postMaterial: THREE.MeshStandardMaterial;
  private markerMaterial: THREE.MeshStandardMaterial;
  private signMaterial: THREE.MeshStandardMaterial;
  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.material = new THREE.MeshStandardMaterial({
      color: "#cbbfa9",
      map: surfaceMap("sand"),
      normalMap: surfaceMap("sand-normal", false),
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.94,
    });
    this.material.onBeforeCompile = (s) => {
      s.uniforms.uDetail = this.sandDetail;
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vTerrain;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvTerrain=(modelMatrix*vec4(position,1.)).xyz;",
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vTerrain; uniform float uDetail;\n${glslNoise}`,
        )
        .replace(
          "#include <map_fragment>",
          `
        #include <map_fragment>
        vec2 p = vTerrain.xz; float sc=-p.y;
        float lane = p.x - (29.0*sin(sc*.0125)-15.0*sin(sc*.023));
        float grain = vnoiseP(p*29.,4096.); float patchiness=fbmP(p*.08,4096.);
        float road = 1.0-smoothstep(7.5,10.8,abs(lane)+(patchiness-.5)*3.);
        float tracks=exp(-pow(abs(abs(lane)-1.12)/.45,2.))+exp(-pow(abs(abs(lane)-4.7)/.52,2.));
        float ripples=sin(p.x*7.4+p.y*3.2+patchiness*8.);
        diffuseColor.rgb*=mix(vec3(1.07,.97,.86),vec3(.68,.7,.68),road);
        diffuseColor.rgb*=.88+patchiness*.32+grain*.13+ripples*.033*(1.-road);
        diffuseColor.rgb*=1.0-clamp(tracks,0.,1.)*.16;
        diffuseColor.rgb*=mix(.46,1.,smoothstep(-.7,.7,vTerrain.y));
        diffuseColor.rgb=mix(vec3(.49,.28,.15)*mix(1.0,.76,road),diffuseColor.rgb,uDetail);
      `,
        );
    };
    this.cliffMaterial = new THREE.MeshStandardMaterial({
      map: surfaceMap("sandstone"),
      normalMap: surfaceMap("sandstone-normal", false),
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: "#c8b2a2",
      vertexColors: true,
      roughness: 0.9,
    });
    const bush = new THREE.TextureLoader().load("/textures/saltbush.webp");
    bush.colorSpace = THREE.SRGBColorSpace;
    bush.anisotropy = 4;
    this.brushMaterial = new THREE.MeshStandardMaterial({
      map: bush,
      color: "#b4b19c",
      alphaTest: 0.43,
      side: THREE.DoubleSide,
      roughness: 0.98,
    });
    this.postMaterial = new THREE.MeshStandardMaterial({
      color: "#675447",
      roughness: 0.82,
      metalness: 0.32,
    });
    this.markerMaterial = new THREE.MeshStandardMaterial({
      color: "#d19a5e",
      roughness: 0.57,
      metalness: 0.25,
    });
    const sign = document.createElement("canvas");
    sign.width = 512;
    sign.height = 248;
    const ink = sign.getContext("2d")!;
    ink.fillStyle = "#454940";
    ink.fillRect(0, 0, 512, 248);
    ink.strokeStyle = "#d7c9a6";
    ink.lineWidth = 5;
    ink.strokeRect(11, 11, 490, 226);
    ink.textAlign = "center";
    ink.fillStyle = "#c5b18c";
    ink.font = "18px monospace";
    ink.fillText("S E C T O R   0 1", 256, 58);
    ink.font = "bold 52px sans-serif";
    ink.fillStyle = "#e3d6b8";
    ink.fillText("DEADWATER", 256, 126);
    ink.font = "bold 30px sans-serif";
    ink.fillText("B A S I N", 256, 174);
    ink.fillStyle = "#b47d4e";
    for (let i = 0; i < 10; i++) {
      ink.save();
      ink.translate(75 + i * 40, 194);
      ink.transform(1, 0, -0.5, 1, 0, 0);
      ink.fillRect(0, 0, 17, 16);
      ink.restore();
    }
    const sr = makeRng(77);
    for (let i = 0; i < 2400; i++) {
      ink.fillStyle = `rgba(65,46,26,${sr() * 0.5})`;
      ink.fillRect(sr() * 512, sr() * 248, 1 + sr() * 4, 1 + sr() * 2);
    }
    const signMap = new THREE.CanvasTexture(sign);
    signMap.colorSpace = THREE.SRGBColorSpace;
    signMap.anisotropy = 8;
    this.signMaterial = new THREE.MeshStandardMaterial({
      map: signMap,
      roughness: 0.75,
      metalness: 0.28,
    });
    this.update(0);
  }
  update(z: number) {
    const at = Math.floor(-z / TILE);
    if (at === this.at) return;
    this.at = at;
    for (const [k, g] of this.tiles)
      if (k < at - 1 || k > at + 4) {
        this.group.remove(g);
        g.traverse((o) => {
          (o as THREE.Mesh).geometry?.dispose();
          if (o instanceof THREE.InstancedMesh) o.dispose();
        });
        this.tiles.delete(k);
      }
    for (let k = at - 1; k <= at + 4; k++)
      if (!this.tiles.has(k)) this.createTile(k);
  }
  private createTile(k: number) {
    const g = new THREE.Group(),
      w = 448,
      cols = (2 * w) / STEP + 1,
      rows = TILE / STEP + 1;
    const positions = new Float32Array(cols * rows * 3),
      uv = new Float32Array(cols * rows * 2),
      ix: number[] = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const n = j * cols + i,
          x = -w + i * STEP,
          z = -(k + 1) * TILE + j * STEP;
        positions.set([x, field(x, z), z], n * 3);
        uv.set([x * 0.16, z * 0.16], n * 2);
        if (i < cols - 1 && j < rows - 1)
          ix.push(n, n + cols, n + 1, n + 1, n + cols, n + cols + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(ix);
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, this.material);
    ground.receiveShadow = true;
    g.add(ground);
    const rng = makeRng(7721 + k * 919);
    for (let j = 0; j < 8; j++) {
      const side = j % 2 ? -1 : 1,
        z = -(k + rng()) * TILE;
      let x = side * (96 + rng() * 249);
      if (basinRadius(x, z) < 1.35) x = 220 + rng() * 120;
      const width = 15 + rng() * 51,
        height = 14 + rng() * 42;
      const m = new THREE.Mesh(
        makeMesa(Math.abs(k * 17 + j) + 9, width, height),
        this.cliffMaterial,
      );
      m.position.set(x, groundHeight(x, z) - 4, z);
      m.rotation.y = rng() * 6.28;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    const d = new THREE.Object3D();
    const bushes = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      this.brushMaterial,
      114,
    );
    for (let i = 0; i < 38; i++) {
      const z = -(k + rng()) * TILE,
        x = routeX(-z) + (rng() > 0.5 ? 1 : -1) * (10 + rng() * 66),
        height = groundHeight(x, z),
        h = 0.42 + rng() * 0.9;
      const theta = rng() * 6.28;
      for (let j = 0; j < 3; j++) {
        d.position.set(x, height + h * 0.49 - 0.035, z);
        d.scale.set(h * 1.7, h, 1);
        d.rotation.set(0, theta + j * 1.047, 0);
        if (height < LAKE_Y + 0.06) d.scale.setScalar(0);
        d.updateMatrix();
        bushes.setMatrixAt(i * 3 + j, d.matrix);
      }
    }
    bushes.receiveShadow = true;
    bushes.castShadow = true;
    g.add(bushes);
    const markers = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.115, 0.98, 0.16),
        this.postMaterial,
        16,
      ),
      tips = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.125, 0.19, 0.17),
        this.markerMaterial,
        16,
      );
    for (let i = 0; i < 16; i++) {
      const z = -(k * TILE + Math.floor(i / 2) * 32 + 8),
        s = i % 2 ? 1 : -1,
        x = routeX(-z) + s * 10.6;
      d.position.set(x, groundHeight(x, z) + 0.45, z);
      d.rotation.set(0.02 * rng(), -routeAngle(-z), s * rng() * 0.07);
      d.scale.setScalar(1);
      d.updateMatrix();
      markers.setMatrixAt(i, d.matrix);
      d.position.y += 0.29;
      d.updateMatrix();
      tips.setMatrixAt(i, d.matrix);
    }
    markers.castShadow = true;
    g.add(markers, tips);
    if (k === 0) {
      const marker = new THREE.Group(),
        z = -43,
        x = routeX(-z) + 11.9,
        y = groundHeight(x, z);
      marker.position.set(x, y, z);
      marker.rotation.set(0, -0.24, -0.037);
      for (const xx of [-1.01, 1.01]) {
        const stake = new THREE.Mesh(
          new THREE.BoxGeometry(0.095, 2.62, 0.1),
          this.postMaterial,
        );
        stake.position.set(xx, 1.31, 0);
        stake.castShadow = true;
        marker.add(stake);
      }
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(2.93, 1.43, 0.09),
        this.postMaterial,
      );
      back.position.y = 2.24;
      back.castShadow = true;
      marker.add(back);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(2.89, 1.4),
        this.signMaterial,
      );
      face.position.set(0, 2.24, 0.049);
      marker.add(face);
      g.add(marker);
    }
    this.tiles.set(k, g);
    this.group.add(g);
  }
  setDetails(sand: boolean, normals: boolean) {
    this.sandDetail.value = +sand;
    this.material.normalScale.setScalar(sand && normals ? 0.35 : 0);
    this.cliffMaterial.normalScale.setScalar(normals ? 0.75 : 0);
  }
}

export function lakeIndex(z: number) {
  return Math.floor((-z + 700) / PERIOD);
}
export function lakeCenterZ(z: number) {
  return -165 - lakeIndex(z) * PERIOD;
}
export function clampDrivingX(x: number, z: number) {
  return clamp(x, routeX(-z) - 38, routeX(-z) + 38);
}

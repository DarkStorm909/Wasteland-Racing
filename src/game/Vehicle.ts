import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createWearMap } from "./textures";
import {
  chromeMaterial,
  glassMaterial,
  patchMaterial,
  RIM_WARM,
} from "./materials";
import { type Finish } from "../settings";
import { surfaceMap } from "./Landscape";
import { fastbackShell, registrationPlate } from "./Bodywork";

export interface Vehicle {
  group: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Mesh[];
  flames: THREE.Mesh[];
  flameMat: THREE.ShaderMaterial;
  tailMat: THREE.MeshBasicMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshBasicMaterial;
  contacts: THREE.Mesh[];
  shadow: THREE.Mesh;
  halfW: number;
  halfL: number;
}
let wearMap: THREE.Texture | undefined;
export function setFinish(v: Vehicle, finish: Finish, roughness = true) {
  const id = `${finish}:${roughness}`;
  if (v.bodyMat.userData.appliedFinish === id) return;
  v.bodyMat.userData.appliedFinish = id;
  wearMap ??= createWearMap(251);
  v.bodyMat.map = surfaceMap("armor");
  v.bodyMat.roughnessMap = roughness ? wearMap : null;
  v.bodyMat.metalnessMap = roughness ? wearMap : null;
  v.bodyMat.color.setRGB(
    ...({
      graphite: [1.1, 1.14, 1.12],
      oxide: [2.3, 1.03, 0.66],
      bone: [3.7, 3.25, 2.65],
    }[finish] as [number, number, number]),
  );
  v.bodyMat.roughness = roughness ? 1 : 0.62;
  v.bodyMat.metalness = roughness ? 1 : 0.56;
  v.bodyMat.needsUpdate = true;
}
let contactTexture: THREE.CanvasTexture | undefined;
function shadowMaterial(opacity: number) {
  if (!contactTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(48, 48, 10, 48, 48, 48);
    g.addColorStop(0, "rgba(15,10,8,1)");
    g.addColorStop(0.63, "rgba(15,10,8,.79)");
    g.addColorStop(1, "rgba(15,10,8,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    contactTexture = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({
    map: contactTexture,
    transparent: true,
    depthWrite: false,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}
function combine(gs: THREE.BufferGeometry[]) {
  const parts = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  gs.forEach((g) => g.dispose());
  return out;
}
export function buildVehicle(
  opts: {
    finish?: Finish;
    palette?: number;
    wreck?: boolean;
    raider?: boolean;
    seed?: number;
  } = {},
): Vehicle {
  const group = new THREE.Group(),
    body = new THREE.Group();
  group.add(body);
  const shell = patchMaterial(
    new THREE.MeshStandardMaterial({
      metalness: 1,
      roughness: 1,
      envMapIntensity: 1.15,
    }),
    "interceptor-paint-v2",
    { rim: { ...RIM_WARM, strength: 0.075, power: 4.5 } },
  );
  const addRim = shell.onBeforeCompile.bind(shell);
  shell.onBeforeCompile = (shader, renderer) => {
    addRim(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
    #ifdef USE_ROUGHNESSMAP
      float oxide=smoothstep(.59,.91,texture2D(roughnessMap,vRoughnessMapUv).g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.068,.036),oxide*.64);
    #endif`,
    );
  };
  const tailMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.25, 0.008, 0.001),
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.36, 0.035, 0.006),
  });
  const M: Record<string, THREE.Material> = {
    body: shell,
    steel: new THREE.MeshStandardMaterial({
      color: "#494d4b",
      metalness: 0.84,
      roughness: 0.38,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: "#252827",
      metalness: 0.6,
      roughness: 0.66,
    }),
    chrome: chromeMaterial(),
    glass: glassMaterial(),
    rubber: new THREE.MeshStandardMaterial({
      color: "#282824",
      roughness: 0.95,
    }),
    head: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.74, 1.05),
    }),
    tail: tailMat,
    core: coreMat,
    rust: new THREE.MeshStandardMaterial({
      color: "#654632",
      metalness: 0.35,
      roughness: 0.8,
    }),
  };
  (M.steel as THREE.MeshStandardMaterial).map = surfaceMap("armor");
  (M.steel as THREE.MeshStandardMaterial).color.set("#e4e4d9");
  shell.normalMap = surfaceMap("armor-normal", false);
  shell.normalScale.setScalar(0.14);
  const parts = new Map<string, THREE.BufferGeometry[]>();
  const put = (
    g: THREE.BufferGeometry,
    m: string,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    g.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)),
    );
    g.translate(x, y, z);
    if (!parts.has(m)) parts.set(m, []);
    parts.get(m)!.push(g);
  };
  const box = (
    m: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => put(new THREE.BoxGeometry(w, h, l), m, x, y, z, rx, ry, rz);
  const round = (
    m: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    r = 0.045,
  ) => put(new RoundedBoxGeometry(w, h, l, 2, r), m, x, y, z);
  const cyl = (
    m: string,
    x: number,
    y: number,
    z: number,
    r: number,
    len: number,
    rx = 0,
    rz = 0,
    open = false,
  ) =>
    put(
      new THREE.CylinderGeometry(r, r, len, 20, 1, open),
      m,
      x,
      y,
      z,
      rx,
      0,
      rz,
    );
  const beam = (m: string, a: number[], b: number[], radius: number) => {
    const p = new THREE.Vector3(...a),
      q = new THREE.Vector3(...b),
      d = q.clone().sub(p);
    const g = new THREE.CylinderGeometry(radius, radius, d.length(), 8);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        d.normalize(),
      ),
    );
    const center = p.add(q).multiplyScalar(0.5);
    put(g, m, center.x, center.y, center.z);
  };
  const panel = (m: string, points: number[][]) => {
    const g = new THREE.BufferGeometry();
    const p = [
      ...points[0],
      ...points[1],
      ...points[2],
      ...points[0],
      ...points[2],
      ...points[3],
    ];
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2),
    );
    g.computeVertexNormals();
    put(g, m);
  };
  put(fastbackShell(), "body");
  round("dark", 0, 0.48, 0.03, 1.75, 0.26, 4.55);
  round("body", 0, 1.116, -1.68, 1.62, 0.105, 1.7, 0.04);
  const roof = 1.81;
  round("body", 0, roof, 0.15, 1.59, 0.105, 1.25);
  M.glass.side = THREE.DoubleSide;
  M.body.side = THREE.DoubleSide;
  M.dark.side = THREE.DoubleSide;
  panel("glass", [
    [-0.92, 1.13, -1.06],
    [0.92, 1.13, -1.06],
    [0.76, 1.78, -0.46],
    [-0.76, 1.78, -0.46],
  ]);
  panel("glass", [
    [-0.94, 1.18, 1.66],
    [-0.76, 1.78, 0.77],
    [0.76, 1.78, 0.77],
    [0.94, 1.18, 1.66],
  ]);
  for (const s of [-1, 1]) {
    round("rubber", s * 0.43, 1.3, 0.48, 0.47, 0.44, 0.21, 0.07);
    round("rubber", s * 0.43, 1.56, 0.51, 0.27, 0.18, 0.14, 0.05);
    panel("glass", [
      [s * 0.96, 1.14, -1.02],
      [s * 0.77, 1.77, -0.44],
      [s * 0.77, 1.77, 0.74],
      [s * 0.97, 1.18, 1.5],
    ]);
    panel("body", [
      [s * 0.94, 1.16, 1.65],
      [s * 0.76, 1.77, 0.77],
      [s * 0.71, 1.77, 0.62],
      [s * 0.85, 1.16, 1.24],
    ]);
    beam("steel", [s * 0.96, 1.13, -1.06], [s * 0.78, 1.8, -0.46], 0.044);
    beam("steel", [s * 0.95, 1.16, 1.65], [s * 0.78, 1.79, 0.76], 0.058);
    beam("dark", [s * 0.97, 1.15, 0.45], [s * 0.78, 1.8, 0.37], 0.044);
    box("steel", s * 1.045, 0.79, 0.02, 0.054, 0.4, 1.73, 0, 0.012 * s);
    box("dark", s * 1.056, 0.47, 0.02, 0.067, 0.075, 1.75);
    beam("steel", [s * 1.032, 0.992, -0.86], [s * 1.037, 0.993, 0.79], 0.014);
    box("chrome", s * 1.091, 1.024, 0.62, 0.04, 0.035, 0.19);
    round("dark", s * 1.065, 1.245, -0.52, 0.2, 0.12, 0.24);
    for (let j = 0; j < 9; j++)
      for (const yy of [0.626, 0.956])
        cyl(
          "chrome",
          s * 1.076,
          yy,
          -0.73 + j * 0.18,
          0.014,
          0.017,
          0,
          Math.PI / 2,
        );
    for (const z of [-1.54, 1.55]) {
      const r = z < 0 ? 0.585 : 0.636;
      const arc = new THREE.Shape();
      arc.absarc(0, 0, r + 0.036, 0, Math.PI, false);
      arc.absarc(0, 0, r, Math.PI, 0, true);
      arc.closePath();
      const a = new THREE.ExtrudeGeometry(arc, {
        depth: 0.083,
        bevelEnabled: true,
        bevelSize: 0.01,
        bevelThickness: 0.013,
        bevelSegments: 2,
        curveSegments: 20,
      }).rotateY(-Math.PI / 2);
      put(
        a,
        "steel",
        s * (z < 0 ? 1.103 : 1.137) + 0.0415,
        z < 0 ? 0.49 : 0.53,
        z,
      );
    }
    for (let j = 0; j < 3; j++)
      box("dark", s * 1.047, 0.96, -0.93 + j * 0.07, 0.035, 0.2, 0.034, -0.2);
  }
  for (let j = 0; j < 6; j++) {
    const k = j / 6;
    box(
      "steel",
      0,
      1.23 + k * 0.54,
      1.61 - k * 0.8,
      1.82 - k * 0.28,
      0.018,
      0.056,
      -0.52,
    );
  }
  round("dark", 0, 1.19, -0.75, 1.69, 0.18, 0.31, 0.06);
  put(
    new THREE.TorusGeometry(0.167, 0.021, 6, 22),
    "rubber",
    -0.42,
    1.338,
    -0.56,
    -0.42,
  );
  for (const s of [-1, 1])
    beam("dark", [s * 0.71, 1.19, 0.99], [-s * 0.7, 1.72, 0.5], 0.028);
  for (let i = 0; i < 2; i++)
    beam(
      "dark",
      [-0.72 + i * 0.85, 1.143, -1.045],
      [-0.3 + i * 0.82, 1.22, -0.958],
      0.012,
    );
  // Recessed lenses, an inset trunk seam and a restrained steel tail lip.
  box("body", 0, 1.101, 2.48, 2.035, 0.064, 0.12, -0.11);
  for (const s of [-1, 1]) {
    beam("dark", [s * 0.82, 1.239, 1.72], [s * 0.82, 1.07, 2.41], 0.009);
    beam("steel", [s * 0.82, 0.67, 2.59], [s * 0.94, 0.69, 2.59], 0.031);
  }
  for (let j = 0; j < 4; j++)
    box("dark", 0, 0.55 + j * 0.106, -2.58, 1.95, 0.04, 0.05);
  box("chrome", 0, 0.45, -2.605, 2.05, 0.095, 0.12);
  box("steel", 0, 0.45, 2.54, 2.07, 0.105, 0.14);
  round("dark", 0, 0.836, 2.533, 1.98, 0.325, 0.061, 0.034);
  for (const s of [-1, 1]) {
    round("steel", s * 0.73, 0.855, 2.581, 0.53, 0.23, 0.052, 0.025);
    for (let j = 0; j < 3; j++)
      box("tail", s * (0.54 + j * 0.157), 0.854, 2.614, 0.129, 0.128, 0.023);
    for (let j = 0; j < 3; j++)
      box("dark", s * 0.697, 0.807 + j * 0.045, 2.629, 0.476, 0.006, 0.005);
    for (let j = 0; j < 5; j++)
      cyl(
        "steel",
        s * (0.18 + j * 0.182),
        1.025,
        2.551,
        0.015,
        0.009,
        Math.PI / 2,
      );
    for (let j = 0; j < 2; j++) {
      cyl(
        "chrome",
        s * (0.72 + j * 0.23),
        0.856,
        -2.59,
        0.115,
        0.04,
        Math.PI / 2,
      );
      cyl(
        "head",
        s * (0.72 + j * 0.23),
        0.856,
        -2.62,
        0.083,
        0.015,
        Math.PI / 2,
      );
    }
    beam("steel", [s * 0.96, 0.36, 2.56], [s * 0.96, 0.71, 2.59], 0.04);
  }
  round("steel", 0, 1.24, -1.55, 0.57, 0.25, 0.61);
  round("dark", 0, 1.406, -1.59, 0.61, 0.14, 0.55);
  for (let i = 0; i < 6; i++)
    box("chrome", -0.24 + i * 0.095, 1.49, -1.59, 0.02, 0.025, 0.48);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      beam(
        "chrome",
        [s * 0.25, 1.29, -1.79 + i * 0.13],
        [s * 0.47, 1.13, -1.65 + i * 0.13],
        0.039,
      );
  // The pulse turret is part of the sprung body, including its roof ring.
  cyl("dark", 0, 1.891, 0.23, 0.315, 0.13);
  cyl("steel", 0, 2.008, 0.23, 0.235, 0.14);
  round("dark", 0, 2.18, 0.19, 0.35, 0.265, 0.77);
  round("steel", -0.227, 2.17, 0.35, 0.16, 0.23, 0.33);
  cyl("dark", 0, 2.205, -0.64, 0.061, 1.22, Math.PI / 2);
  cyl("steel", 0, 2.205, -0.43, 0.088, 0.51, Math.PI / 2);
  cyl("dark", 0, 2.205, -1.245, 0.082, 0.18, Math.PI / 2);
  cyl("rubber", 0, 2.205, -1.341, 0.045, 0.014, Math.PI / 2);
  for (let j = 0; j < 7; j++)
    cyl("dark", 0, 2.205, -0.21 - j * 0.06, 0.096, 0.024, Math.PI / 2);
  for (const s of [-1, 1])
    beam("dark", [s * 0.19, 1.935, 0.39], [s * 0.19, 2.17, 0.32], 0.033);
  const tips: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    cyl("steel", s * 0.79, 0.365, 2.07, 0.123, 1.07, Math.PI / 2);
    cyl("chrome", s * 0.79, 0.365, 2.55, 0.147, 0.22, Math.PI / 2, 0, true);
    cyl("dark", s * 0.79, 0.365, 2.626, 0.121, 0.012, Math.PI / 2);
    cyl("core", s * 0.79, 0.365, 2.637, 0.067, 0.01, Math.PI / 2);
    tips.push(new THREE.Vector3(s * 0.79, 0.365, 2.66));
  }
  parts.forEach((gs, m) => {
    const obj = new THREE.Mesh(combine(gs), M[m]);
    obj.castShadow = obj.receiveShadow = true;
    body.add(obj);
  });
  const plate = registrationPlate();
  plate.position.set(0, 0.823, 2.571);
  body.add(plate);
  const wheels: THREE.Mesh[] = [],
    frontWheels: THREE.Mesh[] = [],
    contacts: THREE.Mesh[] = [];
  for (const z of [-1.54, 1.55])
    for (const side of [-1, 1]) {
      const r = z < 0 ? 0.505 : 0.55,
        half = z < 0 ? 0.174 : 0.208;
      const section = [
        [0.225, -half + 0.034],
        [r * 0.62, -half],
        [r * 0.83, -half - 0.014],
        [r * 0.956, -half + 0.015],
        [r - 0.028, -half + 0.05],
        [r - 0.028, half - 0.05],
        [r * 0.956, half - 0.015],
        [r * 0.83, half + 0.014],
        [r * 0.62, half],
        [0.225, half - 0.034],
      ].map((v) => new THREE.Vector2(v[0], v[1]));
      const tire = new THREE.Mesh(
        new THREE.LatheGeometry(section, 36).rotateZ(Math.PI / 2),
        M.rubber,
      );
      const blocks: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 34; i++)
        for (const stripe of [-1, 1]) {
          const a = ((i + stripe * 0.16) * Math.PI * 2) / 34;
          const b = new THREE.BoxGeometry(half * 0.91, 0.049, 0.085);
          b.rotateY(stripe * 0.3);
          b.translate(stripe * half * 0.44, r - 0.023, 0);
          b.rotateX(a);
          blocks.push(b);
        }
      const emboss: THREE.BufferGeometry[] = [];
      for (const rr of [r * 0.59, r * 0.76, r * 0.83])
        emboss.push(
          new THREE.TorusGeometry(rr, 0.0045, 4, 36)
            .rotateY(Math.PI / 2)
            .translate(side * (half + 0.012), 0, 0),
        );
      tire.add(new THREE.Mesh(combine([...blocks, ...emboss]), M.rubber));
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.246, 0.246, half * 1.99, 24).rotateZ(
          Math.PI / 2,
        ),
        M.dark,
      );
      tire.add(hub);
      const hardware: THREE.BufferGeometry[] = [];
      const lip = new THREE.TorusGeometry(0.231, 0.014, 6, 28)
        .rotateY(Math.PI / 2)
        .translate(side * half, 0, 0);
      hardware.push(lip);
      for (const rr of [r * 0.59, r * 0.76, r * 0.83])
        tire.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(rr, 0.0045, 4, 36)
              .rotateY(Math.PI / 2)
              .translate(side * (half + 0.012), 0, 0),
            M.rubber,
          ),
        );
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        hardware.push(
          new THREE.BoxGeometry(0.037, 0.128, 0.043)
            .translate(side * half, 0.157, 0)
            .rotateX(a),
        );
        hardware.push(
          new THREE.CylinderGeometry(0.018, 0.02, 0.028, 6)
            .rotateZ(Math.PI / 2)
            .translate(
              side * (half + 0.02),
              0.083 * Math.cos(a),
              0.083 * Math.sin(a),
            ),
        );
      }
      hardware.push(
        new THREE.CylinderGeometry(0.07, 0.086, 0.052, 10)
          .rotateZ(Math.PI / 2)
          .translate(side * (half + 0.014), 0, 0),
      );
      tire.add(new THREE.Mesh(combine(hardware), M.steel));
      tire.position.set(side * 1.026, r - 0.01, z);
      tire.rotation.order = "YXZ";
      tire.userData.radius = r;
      tire.castShadow = tire.receiveShadow = true;
      wheels.push(tire);
      if (z < 0) frontWheels.push(tire);
      group.add(tire);
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(half * 3.1, r * 1.63).rotateX(-Math.PI / 2),
        shadowMaterial(0.75),
      );
      patch.position.set(tire.position.x, 0.018, z);
      patch.renderOrder = 2;
      contacts.push(patch);
      group.add(patch);
    }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.96, 5.55).rotateX(-Math.PI / 2),
    shadowMaterial(0.63),
  );
  shadow.position.y = 0.022;
  group.add(shadow);
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uPower: { value: 0.2 } },
    vertexShader: `varying vec2 vUv;uniform float uTime;void main(){vUv=uv;vec3 p=position;p.x+=sin(p.y*14.-uTime*33.)*.023*p.y;p.z+=sin(p.y*19.+uTime*26.)*.019*p.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uTime;uniform float uPower;void main(){float t=vUv.y;float f=.83+.17*sin(t*22.-uTime*39.+sin(vUv.x*25.));vec3 col=mix(vec3(6.5,2.5,.63),vec3(2.8,.29,.024),t);col=mix(col,vec3(1.5,2.1,8.3),smoothstep(.65,1.,uPower)*(1.-t));gl_FragColor=vec4(col,(1.-t)*f*.78);}`,
  });
  const flames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.113, 1.02, 14, 9, true).translate(
    0,
    0.51,
    0,
  );
  for (const p of tips) {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.copy(p);
    f.rotation.x = Math.PI / 2;
    body.add(f);
    flames.push(f);
    f.visible = !opts.wreck;
  }
  if (opts.wreck) {
    tailMat.color.set("#4e1910");
    group.rotation.z = 0.08;
  }
  const v = {
    group,
    body,
    wheels,
    frontWheels,
    flames,
    flameMat,
    tailMat,
    coreMat,
    bodyMat: shell,
    contacts,
    shadow,
    halfW: 1.24,
    halfL: 2.6,
  };
  setFinish(
    v,
    opts.finish ?? (opts.raider ? "oxide" : opts.wreck ? "bone" : "graphite"),
  );
  return v;
}

import * as THREE from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeRng } from "./textures";
import {
  chromeMaterial,
  patchMaterial,
  RIM_WARM,
  rustMaterial,
} from "./materials";
import { buildVehicle, Vehicle } from "./Vehicle";
import {
  groundHeight,
  routeAngle,
  routeX,
  surfaceMap,
  LAKE_Y,
} from "./Landscape";

export type Kind =
  | "boulder"
  | "wreck"
  | "barrel"
  | "raider"
  | "fuel"
  | "scrap"
  | "repair"
  | "cactus"
  | "rock";

export interface Entity {
  kind: Kind;
  obj: THREE.Object3D;
  active: boolean;
  solid: boolean;
  pickup: boolean;
  hw: number;
  hl: number;
  hit: boolean;
  passed: boolean;
  baseY: number;
  vehicle?: Vehicle;
  speed: number;
  targetX: number;
  timer: number;
  spin: number;
  vx: number;
  phase: number;
}

export const PLAYER_HW = 1.15;
export const PLAYER_HL = 2.3;
const LOOKAHEAD = 292;
const LANES = [-6.4, -3.2, 0, 3.2, 6.4];

export interface WorldCallbacks {
  onHit: (e: Entity) => void;
  onPickup: (e: Entity) => void;
  onNearMiss: (e: Entity) => void;
}

function makeRockGeometry(seed: number) {
  const rng = makeRng(seed);
  const ph = Array.from({ length: 6 }, () => rng() * Math.PI * 2);
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
  geo = mergeVertices(geo, 1e-4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      1 +
      0.22 * Math.sin(v.x * 2.1 + ph[0]) * Math.cos(v.y * 1.7 + ph[1]) +
      0.15 * Math.sin(v.z * 3.3 + ph[2]) * Math.sin(v.x * 2.7 + ph[3]) +
      0.07 * Math.sin(v.y * 6.0 + ph[4]) * Math.cos(v.z * 5.0 + ph[5]);
    v.multiplyScalar(n);
    if (v.y < -0.55) v.y = -0.55 + (v.y + 0.55) * 0.3;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function makeCactusGeometry(seed: number) {
  const rng = makeRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const add = (
    g: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rz = 0,
    ry = 0,
  ) => {
    g.rotateZ(rz);
    g.translate(x, y, z);
    g.rotateY(ry);
    parts.push(g);
  };
  const h = 2.2 + rng() * 1.6;
  add(new THREE.CapsuleGeometry(0.34, h, 4, 10), 0, h / 2 + 0.2, 0);
  const arms = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < arms; i++) {
    const ay = 0.8 + rng() * (h - 1.2);
    const ry = rng() * Math.PI * 2;
    add(
      new THREE.CapsuleGeometry(0.2, 0.7, 4, 8),
      0.45,
      ay,
      0,
      Math.PI / 2,
      ry,
    );
    add(
      new THREE.CapsuleGeometry(0.2, 0.9 + rng() * 0.8, 4, 8),
      0.78,
      ay + 0.6,
      0,
      0,
      ry,
    );
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export class World {
  entities: Entity[] = [];
  private pools = new Map<Kind, Entity[]>();
  private group = new THREE.Group();
  private rowAcc = 40;
  private rowInterval = 60;
  private sideAcc = 0;
  private progressZ = 0;
  private raiderAcc = 160;
  private rng = makeRng(7);

  private rockMats: THREE.MeshStandardMaterial[] = [];

  constructor(private scene: THREE.Scene) {
    scene.add(this.group);
    this.build();
  }

  private register(
    kind: Kind,
    obj: THREE.Object3D,
    solid: boolean,
    pickup: boolean,
    hw: number,
    hl: number,
    extra: Partial<Entity> = {},
  ) {
    obj.visible = false;
    this.group.add(obj);
    const e: Entity = {
      kind,
      obj,
      active: false,
      solid,
      pickup,
      hw,
      hl,
      hit: false,
      passed: false,
      baseY: 0,
      speed: 0,
      targetX: 0,
      timer: 0,
      spin: 0,
      vx: 0,
      phase: 0,
      ...extra,
    };
    this.entities.push(e);
    if (!this.pools.has(kind)) this.pools.set(kind, []);
    this.pools.get(kind)!.push(e);
    return e;
  }

  private build() {
    // --- boulders with crack normal maps
    for (let i = 0; i < 2; i++) {
      const m = new THREE.MeshStandardMaterial({
        map: surfaceMap("sandstone"),
        normalMap: surfaceMap("sandstone-normal", false),
        color: new THREE.Color(i ? "#b8aaa0" : "#d5b79d"),
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughness: 1,
        metalness: 0,
      });
      patchMaterial(m, "rim-rock", {
        rim: { ...RIM_WARM, strength: 0.065, power: 4.5 },
      });
      this.rockMats.push(m);
    }
    const rockGeos = Array.from({ length: 6 }, (_, i) =>
      makeRockGeometry(900 + i * 13),
    );
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(
        rockGeos[i % rockGeos.length],
        this.rockMats[i % 2],
      );
      mesh.castShadow = mesh.receiveShadow = true;
      this.register("boulder", mesh, true, false, 1, 1);
    }
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(
        rockGeos[(i + 2) % rockGeos.length],
        this.rockMats[(i + 1) % 2],
      );
      mesh.castShadow = mesh.receiveShadow = true;
      this.register("rock", mesh, false, false, 0, 0);
    }
    // --- wrecks
    for (let i = 0; i < 2; i++) {
      const v = buildVehicle({
        wreck: true,
        palette: 1 + (i % 5),
        seed: 40 + i,
      });
      this.register("wreck", v.group, true, false, 1.5, 2.5, { vehicle: v });
    }
    // --- raiders
    for (let i = 0; i < 2; i++) {
      const v = buildVehicle({
        raider: true,
        palette: 1 + (i % 5),
        seed: 80 + i,
      });
      this.register("raider", v.group, true, false, 1.3, 2.4, { vehicle: v });
    }
    // --- barrels
    {
      const body = new THREE.CylinderGeometry(0.46, 0.46, 1.15, 16);
      const ringGeo = mergeGeometries(
        [
          new THREE.TorusGeometry(0.47, 0.035, 8, 20)
            .rotateX(Math.PI / 2)
            .translate(0, 0.35, 0),
          new THREE.TorusGeometry(0.47, 0.035, 8, 20)
            .rotateX(Math.PI / 2)
            .translate(0, -0.35, 0),
        ],
        false,
      )!;
      const band = new THREE.CylinderGeometry(0.465, 0.465, 0.22, 16);
      const barrelMat = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xa63a1a,
          metalness: 0.25,
          roughness: 0.6,
        }),
        "rim-barrel",
        { rim: RIM_WARM },
      );
      const bandMat = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xe0b030,
          metalness: 0.2,
          roughness: 0.55,
        }),
        "rim-barrel",
        { rim: RIM_WARM },
      );
      const ringMat = rustMaterial();
      for (let i = 0; i < 8; i++) {
        const g = new THREE.Group();
        const b = new THREE.Mesh(body, barrelMat);
        const r = new THREE.Mesh(ringGeo, ringMat);
        const bd = new THREE.Mesh(band, bandMat);
        b.castShadow = b.receiveShadow = true;
        g.add(b, r, bd);
        g.position.y = 0.575;
        this.register("barrel", g, true, false, 0.55, 0.55);
      }
    }
    // --- pickups: fuel cells (subsurface scattering), scrap, repair
    {
      const shell = new THREE.CapsuleGeometry(0.34, 0.7, 4, 14);
      const shellMat = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x1b8fa8,
          roughness: 0.28,
          metalness: 0.0,
          emissive: new THREE.Color(0.02, 0.18, 0.22),
        }),
        "sss-fuel",
        {
          sss: {
            color: new THREE.Color(0.25, 1.0, 1.1),
            distortion: 0.5,
            power: 2.0,
            scale: 2.2,
            ambient: 0.35,
            thickness: 1.0,
          },
          rim: {
            color: new THREE.Color(0.4, 1.0, 1.0),
            power: 3,
            strength: 0.5,
          },
        },
      );
      const capGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.18, 12);
      const capMat = chromeMaterial();
      const glowGeo = new THREE.SphereGeometry(0.1, 10, 8);
      const glowMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.2, 4.0, 4.5),
      });
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const s = new THREE.Mesh(shell, shellMat);
        s.castShadow = true;
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.72;
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.y = 0.86;
        g.add(s, cap, glow);
        this.register("fuel", g, false, true, 0.7, 0.7, { baseY: 0.9 });
      }
      const rim = mergeGeometries(
        [
          new THREE.TorusGeometry(0.48, 0.14, 10, 22),
          new THREE.CylinderGeometry(0.3, 0.3, 0.14, 12).rotateX(Math.PI / 2),
          new THREE.BoxGeometry(0.72, 0.1, 0.1),
          new THREE.BoxGeometry(0.1, 0.72, 0.1),
        ],
        false,
      )!;
      const chrome = chromeMaterial();
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(rim, chrome);
        m.castShadow = true;
        this.register("scrap", m, false, true, 0.7, 0.7, { baseY: 0.9 });
      }
      const kitGeo = new THREE.BoxGeometry(0.8, 0.5, 0.8);
      const kitMat = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xb3261e,
          metalness: 0.3,
          roughness: 0.45,
        }),
        "rim-kit",
        { rim: RIM_WARM },
      );
      const crossGeo = mergeGeometries(
        [
          new THREE.BoxGeometry(0.5, 0.52, 0.14),
          new THREE.BoxGeometry(0.14, 0.52, 0.5),
        ],
        false,
      )!;
      const crossMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.2, 2.2, 2.2),
      });
      for (let i = 0; i < 2; i++) {
        const g = new THREE.Group();
        const k = new THREE.Mesh(kitGeo, kitMat);
        k.castShadow = true;
        g.add(k, new THREE.Mesh(crossGeo, crossMat));
        this.register("repair", g, false, true, 0.7, 0.7, { baseY: 0.8 });
      }
    }
    // --- cacti (subsurface scattering lets the low sun bleed through)
    {
      const cactusMat = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x526249,
          roughness: 0.86,
          metalness: 0,
        }),
        "sss-cactus",
        {
          sss: {
            color: new THREE.Color(0.68, 0.83, 0.32),
            distortion: 0.38,
            power: 3.2,
            scale: 0.8,
            ambient: 0.05,
            thickness: 0.6,
          },
          rim: {
            color: new THREE.Color(1.0, 0.8, 0.4),
            power: 4.2,
            strength: 0.065,
          },
        },
      );
      const geos = Array.from({ length: 5 }, (_, i) =>
        makeCactusGeometry(300 + i * 7),
      );
      for (let i = 0; i < 16; i++) {
        const m = new THREE.Mesh(geos[i % geos.length], cactusMat);
        m.castShadow = m.receiveShadow = true;
        this.register("cactus", m, false, false, 0, 0);
      }
    }
  }

  setNormals(on: boolean) {
    this.rockMats.forEach((m) => m.normalScale.setScalar(on ? 1.15 : 0));
  }

  private take(kind: Kind): Entity | null {
    const pool = this.pools.get(kind);
    if (!pool) return null;
    for (const e of pool) if (!e.active) return e;
    return null;
  }

  private activate(e: Entity, x: number, y: number, z: number) {
    e.active = true;
    e.hit = false;
    e.passed = false;
    e.timer = 0;
    e.spin = 0;
    e.vx = 0;
    e.obj.visible = true;
    e.obj.scale.setScalar(1);
    e.obj.position.set(x, y + groundHeight(x, z), z);
    e.obj.rotation.set(0, 0, 0);
  }

  deactivate(e: Entity) {
    e.active = false;
    e.obj.visible = false;
    if (e.vehicle) e.vehicle.flames.forEach((f) => (f.visible = false));
  }

  reset() {
    this.entities.forEach((e) => this.deactivate(e));
    this.rowAcc = 40;
    this.sideAcc = 0;
    this.progressZ = 0;
    this.raiderAcc = 0;
    this.rowInterval = 57;
    for (let z = -330; z < 25; z += 7.8) this.spawnSide(z);
    for (const z of [-66, -128, -193, -251]) this.spawnRow(1, z);
  }

  private spawnRow(level: number, z: number) {
    const rng = this.rng;
    const safe = Math.floor(rng() * LANES.length);
    const maxObst = Math.min(5, 1 + Math.floor(level * 0.6 + rng() * 1.5));
    const slots = LANES.map((_, i) => i).filter((i) => Math.abs(i - safe) > 1);
    // shuffle
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    const count = Math.min(maxObst, slots.length);
    for (let i = 0; i < count; i++) {
      const zz = z + (rng() - 0.5) * 10;
      const x = routeX(-zz) + LANES[slots[i]] + (rng() - 0.5) * 0.75;
      const r = rng();
      if (r < 0.5) this.spawnBoulder(x, zz);
      else if (r < 0.72) this.spawnWreck(x, zz);
      else this.spawnBarrel(x, zz);
    }
    // pickups in the safe lane
    if (rng() < 0.65) {
      const x = routeX(-z) + LANES[safe] + (rng() - 0.5) * 0.7;
      const r = rng();
      const kind: Kind = r < 0.38 ? "fuel" : r < 0.92 ? "scrap" : "repair";
      const e = this.take(kind);
      if (e) {
        this.activate(e, x, e.baseY, z + (rng() - 0.5) * 8);
        e.phase = rng() * Math.PI * 2;
      }
    }
  }

  private spawnBoulder(x: number, z: number) {
    const e = this.take("boulder");
    if (!e) return;
    const s = 1.3 + this.rng() * 1.3;
    this.activate(e, x, 0.12 * s, z);
    e.obj.scale.set(
      s * (0.85 + this.rng() * 0.4),
      s * (0.7 + this.rng() * 0.4),
      s * (0.85 + this.rng() * 0.4),
    );
    e.obj.rotation.y = this.rng() * Math.PI * 2;
    e.hw = e.obj.scale.x * 0.82;
    e.hl = e.obj.scale.z * 0.82;
  }

  private spawnWreck(x: number, z: number) {
    const e = this.take("wreck");
    if (!e) return this.spawnBoulder(x, z);
    this.activate(e, x, -0.25, z);
    e.obj.rotation.y = -routeAngle(-z) + (this.rng() - 0.5) * 1.1;
    e.obj.rotation.z = (this.rng() - 0.5) * 0.45;
  }

  private spawnBarrel(x: number, z: number) {
    const n = 1 + Math.floor(this.rng() * 3);
    for (let i = 0; i < n; i++) {
      const e = this.take("barrel");
      if (!e) return;
      this.activate(
        e,
        x + (i - (n - 1) / 2) * 1.05,
        0.575,
        z + (this.rng() - 0.5) * 0.6,
      );
      e.obj.rotation.y = this.rng() * Math.PI;
    }
  }

  private spawnRaider(level: number, playerSpeed: number) {
    const e = this.take("raider");
    if (!e) return;
    const z = this.progressZ - 165 - this.rng() * 25;
    const x = routeX(-z) + LANES[Math.floor(this.rng() * LANES.length)];
    this.activate(e, x, 0, z);
    e.speed =
      playerSpeed * (0.55 + this.rng() * 0.2 + Math.min(0.15, level * 0.015));
    e.targetX = x - routeX(-z);
    e.timer = 1 + this.rng() * 2;
    e.phase = this.rng() * 10;
  }

  private spawnSide(z: number) {
    const side = this.rng() < 0.5 ? -1 : 1;
    const x = routeX(-z) + side * (12 + this.rng() * 53);
    const kind: Kind = this.rng() < 0.45 ? "cactus" : "rock";
    const e = this.take(kind);
    if (!e) return;
    if (kind === "cactus" && groundHeight(x, z) < LAKE_Y + 0.1) return;
    const y = 0;
    if (kind === "rock") {
      const s = 1.5 + this.rng() * 3.5;
      this.activate(e, x, y - 0.35 * s, z);
      e.obj.scale.set(
        s * (0.8 + this.rng() * 0.5),
        s * (0.6 + this.rng() * 0.5),
        s * (0.8 + this.rng() * 0.5),
      );
      e.obj.rotation.y = this.rng() * Math.PI * 2;
    } else {
      const s = 0.57 + this.rng() * 0.57;
      this.activate(e, x, y - 0.25, z);
      e.obj.scale.setScalar(s);
      e.obj.rotation.y = this.rng() * Math.PI * 2;
    }
  }

  update(
    dt: number,
    dz: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    level: number,
    time: number,
    cb: WorldCallbacks,
  ) {
    this.progressZ = playerZ;
    // ---- spawning
    this.rowAcc += dz;
    if (this.rowAcc >= this.rowInterval) {
      this.rowAcc = 0;
      this.rowInterval = Math.max(26, 64 - level * 4) + this.rng() * 22;
      this.spawnRow(level, playerZ - LOOKAHEAD);
    }
    this.sideAcc += dz;
    while (this.sideAcc >= 9) {
      this.sideAcc -= 9;
      this.spawnSide(playerZ - LOOKAHEAD - 8);
    }
    this.raiderAcc += dz;
    if (this.raiderAcc > Math.max(90, 260 - level * 22)) {
      this.raiderAcc = 0;
      if (this.rng() < Math.min(0.85, 0.25 + level * 0.1))
        this.spawnRaider(level, playerSpeed);
    }

    // ---- simulate
    for (const e of this.entities) {
      if (!e.active) continue;
      const o = e.obj;

      switch (e.kind) {
        case "fuel":
        case "scrap":
        case "repair":
          o.rotation.y += dt * 2.2;
          o.position.y =
            groundHeight(o.position.x, o.position.z) +
            e.baseY +
            Math.sin(time * 3 + e.phase) * 0.12;
          if (e.kind === "scrap")
            o.rotation.x = Math.sin(time * 1.5 + e.phase) * 0.4;
          if (e.hit) {
            // collected: fly up & shrink
            e.timer += dt;
            o.position.y += dt * 6;
            o.scale.setScalar(Math.max(0.001, 1 - e.timer * 3));
            if (e.timer > 0.35) {
              this.deactivate(e);
              o.scale.setScalar(1);
            }
          }
          break;
        case "raider": {
          const v = e.vehicle!;
          if (!e.hit) {
            o.position.z -= e.speed * dt;
            e.timer -= dt;
            if (e.timer <= 0) {
              e.timer = 1.2 + this.rng() * 2.2;
              const aggressive =
                this.rng() < Math.min(0.75, 0.25 + level * 0.08);
              e.targetX = aggressive
                ? Math.max(-7, Math.min(7, playerX - routeX(-playerZ)))
                : LANES[Math.floor(this.rng() * LANES.length)];
            }
            const maxV = 5 + level * 0.6;
            const dx = routeX(-o.position.z) + e.targetX - o.position.x;
            const step = Math.sign(dx) * Math.min(Math.abs(dx), maxV * dt);
            o.position.x += step;
            e.vx = step / Math.max(dt, 1e-4);
            o.rotation.y = -Math.atan2(e.vx, Math.max(1, e.speed));
            o.position.y = groundHeight(o.position.x, o.position.z);
            v.body.rotation.z = e.vx * 0.004;
            const nitro = Math.sin(time * 0.7 + e.phase) > 0.75;
            v.flames.forEach((f) => {
              f.visible = nitro;
              f.scale.set(0.6, 0.5 + Math.random() * 0.6, 0.6);
            });
          } else {
            // spun out
            e.timer += dt;
            o.rotation.y += e.spin * dt;
            o.position.x += e.vx * dt;
            o.position.z -= e.speed * dt * Math.max(0, 1 - e.timer * 0.8);
            if (e.timer > 3.5) this.deactivate(e);
          }
          const roll = (-e.speed * dt) / 0.53;
          v.wheels.forEach((w) => (w.rotation.x += roll));
          v.frontWheels.forEach((w) => (w.rotation.y = -e.vx * 0.04));
          break;
        }
        case "barrel":
          if (e.hit) {
            e.timer += dt;
            o.position.y += dt * (9 - e.timer * 14);
            o.position.x += e.vx * dt;
            o.rotation.x += dt * 9;
            o.rotation.z += dt * 5;
            if (e.timer > 1.2) this.deactivate(e);
          }
          break;
        default:
          break;
      }
      // recycle
      if (o.position.z > playerZ + 40 || o.position.z < playerZ - 480) {
        this.deactivate(e);
        continue;
      }
      // player collision
      if ((e.solid || e.pickup) && !e.hit) {
        const dx = Math.abs(o.position.x - playerX);
        const dzp = Math.abs(o.position.z - playerZ);
        if (dx < e.hw + PLAYER_HW && dzp < e.hl + PLAYER_HL) {
          e.hit = true;
          e.timer = 0;
          if (e.pickup) cb.onPickup(e);
          else cb.onHit(e);
        }
      }
      if (e.solid && !e.passed && o.position.z - playerZ > PLAYER_HL + e.hl) {
        e.passed = true;
        if (!e.hit && Math.abs(o.position.x - playerX) < e.hw + PLAYER_HW + 1.4)
          cb.onNearMiss(e);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  }
}

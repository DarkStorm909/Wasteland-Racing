import * as THREE from "three";
import { ToneMappingMode } from "postprocessing";
import { Input } from "./Input";
import {
  Landscape,
  groundHeight,
  routeAngle,
  routeX,
  sectorName,
  LAKE_Y,
  clampDrivingX,
} from "./Landscape";
import { DesertLake } from "./Water";
import { Atmosphere } from "./Atmosphere";
import { Particles } from "./Particles";
import { PostFX } from "./PostFX";
import { TireTracks } from "./TireTracks";
import { World, type Entity } from "./World";
import { buildVehicle, setFinish, type Vehicle } from "./Vehicle";
import { sharedUniforms } from "./materials";
import { bestScore, type Settings } from "../settings";

export type GameStatus = "ready" | "playing" | "paused" | "gameover";
export interface HudState {
  status: GameStatus;
  score: number;
  best: number;
  level: number;
  distance: number;
  speed: number;
  health: number;
  nitro: number;
  nitroActive: boolean;
  message: string | null;
  fps: number;
  gear: number;
  sector: string;
  progress: number;
  newRecord: boolean;
  heading: number;
  offroad: boolean;
}
export const emptyHud: HudState = {
  status: "ready",
  score: 0,
  best: 0,
  level: 1,
  distance: 0,
  speed: 0,
  health: 100,
  nitro: 100,
  nitroActive: false,
  message: null,
  fps: 0,
  gear: 1,
  sector: "Deadwater Basin",
  progress: 0,
  newRecord: false,
  heading: 0,
  offroad: false,
};
const clamp = THREE.MathUtils.clamp;
const approach = (a: number, b: number, rate: number, dt: number) =>
  THREE.MathUtils.lerp(a, b, 1 - Math.exp(-rate * dt));

export class Game {
  readonly input: Input;
  status: GameStatus = "ready";
  private scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(56, 1, 0.12, 1800);
  private sun = new THREE.DirectionalLight("#ffe4be", 3.4);
  private sunDir = new THREE.Vector3(-0.61, 0.51, -0.6).normalize();
  private terrain: Landscape;
  private sky: Atmosphere;
  private lake: DesertLake;
  private player: Vehicle;
  private world: World;
  private dust: Particles;
  private post: PostFX;
  private tracks: TireTracks;
  private reflection: THREE.WebGLCubeRenderTarget;
  private probe: THREE.CubeCamera;
  private lastProbeZ = 0;
  private tailLight = new THREE.PointLight("#ff8b31", 0, 5, 2);
  private pulse = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.027, 1, 6),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(5.9, 2.5, 0.7),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  private fireCooldown = 0;
  private flashTime = 0;
  private x = 0;
  private z = 0;
  private yaw = 0;
  private steering = 0;
  private speed = 0;
  private meters = 0;
  private score = 0;
  private best = bestScore();
  private newRecord = false;
  private level = 1;
  private armor = 100;
  private nitro = 100;
  private boosting = false;
  private exhausted = false;
  private hitTime = 0;
  private hitShake = 0;
  private t = 0;
  private timeSinceStart = 0;
  private msg = "";
  private msgTime = 0;
  private emitDust = 0;
  private offroad = false;
  private cameraYaw = 0;
  private cameraAnchor = new THREE.Vector2();
  private bodyY = 0;
  private springV = 0;
  private lastSpeed = 0;
  private dtCarry = 0;
  private raf = 0;
  private lastT = performance.now();
  private frameTime = 0;
  private frameCount = 0;
  private fps = 60;
  private hudTime = 0;
  private disposed = false;
  private needsFrame = true;
  private ro: ResizeObserver;
  private renderScale = 1;
  private software = false;
  private qualityScale = 1;
  private pixels = 1;
  private ctx: AudioContext | null;
  private audio: {
    a: OscillatorNode;
    b: OscillatorNode;
    gain: GainNode;
    filter: BiquadFilterNode;
  } | null = null;
  private settings: Settings;
  constructor(
    private canvas: HTMLCanvasElement,
    settings: Settings,
    private onHud: (hud: HudState) => void,
    ctx: AudioContext | null = null,
  ) {
    this.ctx = ctx;
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.input = new Input();
    const gl = this.renderer.getContext(),
      info = gl.getExtension("WEBGL_debug_renderer_info");
    this.software = !!(
      info &&
      /swiftshader|llvmpipe|software/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      )
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 0.91;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color("#a1a4a1");
    this.scene.fog = new THREE.FogExp2("#b9a18d", 0.0015);
    this.sky = new Atmosphere(this.scene, this.sunDir);
    this.sky.clouds(settings.shaders && settings.effects.clouds);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(1536, 1536);
    sh.camera.left = -29;
    sh.camera.right = 29;
    sh.camera.top = 29;
    sh.camera.bottom = -29;
    sh.camera.near = 1;
    sh.camera.far = 145;
    sh.normalBias = 0.018;
    sh.bias = -0.00022;
    sh.radius = 3.2;
    this.sun.position.copy(this.sunDir).multiplyScalar(64);
    this.scene.add(
      this.sun,
      this.sun.target,
      new THREE.HemisphereLight("#cbdfed", "#a57a54", 0.93),
    );
    this.terrain = new Landscape(this.scene);
    this.lake = new DesertLake(
      this.scene,
      this.sunDir,
      settings.quality === "cinematic" && !this.software,
    );
    this.player = buildVehicle({ finish: settings.finish });
    this.scene.add(this.player.group);
    this.tailLight.position.set(0, 0.55, 2.82);
    this.player.body.add(this.tailLight);
    this.pulse.visible = false;
    this.pulse.frustumCulled = false;
    this.scene.add(this.pulse);
    this.world = new World(this.scene);
    this.tracks = new TireTracks(this.scene);
    this.dust = new Particles(560, 1);
    this.scene.add(this.dust.points);
    // Bounded probe storage keeps grazing-angle samples from polluting specular mips.
    this.reflection = new THREE.WebGLCubeRenderTarget(128, {
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.probe = new THREE.CubeCamera(0.2, 1800, this.reflection);
    this.scene.environmentIntensity = 0.82;
    this.post = new PostFX(
      this.renderer,
      this.scene,
      this.camera,
      this.sunDir,
      new THREE.Color("#ffd19c"),
      { ao: true, smaa: !this.software },
    );
    this.applySettings(settings);
    this.ro = new ResizeObserver(this.resize);
    this.ro.observe(canvas);
    this.resize();
    this.loop();
  }
  private resize = () => {
    const w = Math.max(1, this.canvas.clientWidth),
      h = Math.max(1, this.canvas.clientHeight);
    this.pixels =
      Math.min(
        devicePixelRatio,
        1.4,
        this.qualityScale,
        (this.software
          ? this.settings.quality === "cinematic"
            ? 1080
            : 800
          : 1620) / w,
      ) * this.renderScale;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixels);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h);
    this.dust.setPixelRatio(this.pixels);
    this.needsFrame = true;
  };
  applySettings(s: Settings) {
    this.settings = s;
    const active = (k: keyof Settings["effects"]) => s.shaders && s.effects[k];
    this.qualityScale =
      s.quality === "cinematic" ? 1.2 : s.quality === "balanced" ? 0.86 : 0.62;
    if (this.renderer.shadowMap.enabled !== active("shadows"))
      this.scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material;
        if (mat)
          (Array.isArray(mat) ? mat : [mat]).forEach(
            (m) => (m.needsUpdate = true),
          );
      });
    this.renderer.shadowMap.enabled = active("shadows");
    const shadowSize = this.software
      ? 768
      : s.quality === "cinematic"
        ? 2048
        : s.quality === "balanced"
          ? 1024
          : 768;
    if (this.sun.shadow.mapSize.x !== shadowSize) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    const reflectionSize = this.software
      ? 256
      : s.quality === "cinematic"
        ? 768
        : s.quality === "balanced"
          ? 384
          : 192;
    this.lake.mesh.getRenderTarget().setSize(reflectionSize, reflectionSize);
    this.sky.clouds(active("clouds"));
    this.lake.settings(active("reflections"), active("caustics"), s.shaders);
    this.terrain.setDetails(active("sand"), active("normals"));
    this.world.setNormals(active("normals"));
    sharedUniforms.rimEnabled.value = +active("rim");
    sharedUniforms.scatteringEnabled.value = +active("sss");
    setFinish(this.player, s.finish, active("materials"));
    for (const e of this.world.entities)
      if (e.vehicle)
        setFinish(
          e.vehicle,
          e.kind === "raider" ? "oxide" : "bone",
          active("materials"),
        );
    this.post.fogPass.enabled = active("fog");
    this.post.bloomPass.enabled = active("bloom");
    if (this.post.ao) this.post.ao.enabled = active("ao");
    this.post.fog.uniforms.get("uFogSteps")!.value = this.software
      ? 8
      : s.quality === "cinematic"
        ? 20
        : 12;
    this.sky.mesh.material.uniforms.uCloudSteps.value = this.software
      ? 9
      : s.quality === "cinematic"
        ? 18
        : 12;
    if (this.post.aaPass)
      this.post.aaPass.enabled = s.shaders && s.quality === "cinematic";
    this.post.tone.mode = active("filmic")
      ? ToneMappingMode.ACES_FILMIC
      : ToneMappingMode.LINEAR;
    this.post.fog.density = Math.min(
      0.0055,
      0.00185 + (this.level - 1) * 0.00023,
    );
    this.resize();
    this.needsFrame = true;
    if (this.status === "playing" && s.sound) this.initAudio();
    this.updateAudio();
  }
  start() {
    this.status = "playing";
    this.x =
      this.z =
      this.meters =
      this.score =
      this.speed =
      this.t =
      this.timeSinceStart =
        0;
    this.armor = this.nitro = 100;
    this.level = 1;
    this.newRecord = false;
    this.boosting = this.exhausted = false;
    this.hitTime = this.hitShake = this.msgTime = this.steering = 0;
    this.msg = "";
    this.yaw = this.cameraYaw = routeAngle(0);
    this.cameraAnchor.set(this.x, this.z);
    this.input.enabled = true;
    this.input.reset();
    this.world.reset();
    this.tracks.reset();
    this.dust.clear();
    this.terrain.update(0);
    this.lake.update(0, 0);
    this.pulse.visible = false;
    this.fireCooldown = this.flashTime = 0;
    this.bodyY = groundHeight(0, 0);
    this.springV = 0;
    this.speed = this.settings.autoGas ? 2 : 0;
    this.lastSpeed = this.speed;
    this.dtCarry = 0;
    this.updateRig(1 / 60);
    this.camera.position.set(this.x + 2.7, this.bodyY + 2.5, 7.4);
    this.updateCamera(1 / 60);
    this.refreshEnvironment();
    this.post.fog.density = 0.00185;
    this.lastT = performance.now();
    if (this.settings.sound) this.initAudio();
    this.sendHud();
  }
  pause() {
    if (this.status !== "playing") return;
    this.status = "paused";
    this.input.enabled = false;
    this.input.reset();
    this.updateAudio();
    this.sendHud();
    this.needsFrame = true;
  }
  resume() {
    if (this.status !== "paused") return;
    this.status = "playing";
    this.input.reset();
    this.input.enabled = true;
    this.lastT = performance.now();
    this.dtCarry = 0;
    if (this.settings.sound) this.initAudio();
    this.sendHud();
  }
  private initAudio() {
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      void this.ctx.resume().catch(() => {});
      if (this.audio) return;
      const c = this.ctx,
        a = c.createOscillator(),
        b = c.createOscillator(),
        gain = c.createGain(),
        filter = c.createBiquadFilter();
      a.type = "sawtooth";
      b.type = "triangle";
      a.frequency.value = 36;
      b.frequency.value = 18;
      filter.type = "lowpass";
      filter.frequency.value = 290;
      filter.Q.value = 0.7;
      gain.gain.value = 0;
      a.connect(filter);
      b.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      a.start();
      b.start();
      this.audio = { a, b, gain, filter };
    } catch {
      /* Muted driving remains available. */
    }
  }
  private updateAudio() {
    if (!this.audio || !this.ctx) return;
    const a = this.audio,
      t = this.ctx.currentTime;
    const rpm =
      37 +
      Math.min(91, this.speed * 1.38) +
      ((this.speed * 2.3) % 25) +
      (this.boosting ? 22 : 0);
    a.a.frequency.setTargetAtTime(rpm, t, 0.11);
    a.b.frequency.setTargetAtTime(rpm * 0.496, t, 0.13);
    a.filter.frequency.setTargetAtTime(
      210 + this.speed * 9 + (this.boosting ? 290 : 0),
      t,
      0.16,
    );
    a.gain.gain.setTargetAtTime(
      this.settings.sound && this.status === "playing"
        ? this.settings.volume * (0.028 + Math.min(0.031, this.speed * 0.0009))
        : 0,
      t,
      0.07,
    );
  }
  private flash(text: string, seconds = 1.5) {
    this.msg = text;
    this.msgTime = seconds;
  }
  private particles(
    x: number,
    y: number,
    z: number,
    n: number,
    color: number[],
    smoke = false,
  ) {
    for (let i = 0; i < n; i++) {
      const rad = Math.random() * Math.PI * 2,
        v = 1.3 + Math.random() * (smoke ? 3 : 7);
      this.dust.spawn(
        x,
        y,
        z,
        Math.cos(rad) * v,
        1.1 + Math.random() * 5,
        Math.sin(rad) * v,
        smoke ? 1.4 : 0.19,
        smoke ? 1.6 : 0.4 + Math.random() * 0.6,
        color[0],
        color[1],
        color[2],
        smoke ? 2.5 : 0.5,
        1.45,
        smoke ? -0.35 : 6,
        smoke ? 0.4 : 0.9,
      );
    }
  }
  private onHit = (e: Entity) => {
    if (this.status !== "playing") return;
    e.vx = (e.obj.position.x > this.x ? 1 : -1) * 3.4;
    e.spin = e.vx * 0.66;
    if (this.hitTime > 0) return;
    const loss = e.kind === "barrel" ? 12 : e.kind === "raider" ? 16 : 23;
    this.armor = Math.max(0, this.armor - loss);
    this.speed *= 0.48;
    this.hitTime = 1.5;
    this.hitShake = 0.37;
    this.particles(this.x, this.bodyY + 0.6, this.z, 25, [3.8, 1.3, 0.19]);
    if (e.kind === "barrel")
      this.particles(
        e.obj.position.x,
        e.obj.position.y + 0.45,
        e.obj.position.z,
        12,
        [2.8, 0.77, 0.12],
        true,
      );
    this.flash(`ARMOR HIT  /  -${loss}`);
    if (this.armor <= 0) this.gameOver();
  };
  private onPickup = (e: Entity) => {
    const n = e.kind === "fuel" ? 150 : e.kind === "repair" ? 100 : 75;
    if (e.kind === "fuel") this.nitro = Math.min(100, this.nitro + 37);
    if (e.kind === "repair") this.armor = Math.min(100, this.armor + 30);
    this.score += n * this.level;
    this.flash(
      e.kind === "repair"
        ? "REPAIR KIT  /  +30 ARMOR"
        : `${e.kind === "fuel" ? "NITRO CELL" : "SCRAP SALVAGED"}  /  +${n * this.level}`,
    );
    const p = e.obj.position;
    this.particles(
      p.x,
      p.y,
      p.z,
      13,
      e.kind === "fuel" ? [0.36, 1.4, 2] : [2.3, 1.6, 0.71],
    );
    this.exhausted = false;
  };
  private onNearMiss = () => {
    this.score += 45 * this.level;
    this.flash(`CLOSE CALL  /  +${45 * this.level}`, 1.1);
  };
  private firePulse() {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    let target: Entity | null = null,
      reach = 95;
    for (const e of this.world.entities) {
      if (!e.active || !e.solid || e.hit) continue;
      const dx = e.obj.position.x - this.x,
        dz = e.obj.position.z - this.z;
      const ahead = dx * s - dz * c;
      if (
        ahead > 2.1 &&
        ahead < reach &&
        Math.abs(dx * c + dz * s) < e.hw + 0.33
      ) {
        target = e;
        reach = ahead;
      }
    }
    const from = new THREE.Vector3(
      this.x + s * 1.34,
      this.bodyY + 2.2,
      this.z - c * 1.34,
    );
    const to = target
      ? target.obj.position
          .clone()
          .add(new THREE.Vector3(0, target.kind === "raider" ? 1.15 : 0.45, 0))
      : new THREE.Vector3(
          this.x + s * reach,
          this.bodyY + 2.2,
          this.z - c * reach,
        );
    const path = to.clone().sub(from);
    this.pulse.scale.set(1, path.length(), 1);
    this.pulse.position.copy(from).lerp(to, 0.5);
    this.pulse.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      path.normalize(),
    );
    this.pulse.visible = true;
    this.flashTime = 0.075;
    this.fireCooldown = 0.56;
    if (!target) return;
    this.particles(to.x, to.y, to.z, 12, [3.4, 1.65, 0.57]);
    if (target.kind === "barrel" || target.kind === "raider") {
      target.hit = true;
      target.timer = 0;
      target.spin = 3.1;
      target.vx = target.obj.position.x > this.x ? 3.7 : -3.7;
      const pts = (target.kind === "raider" ? 120 : 40) * this.level;
      this.score += pts;
      this.flash(
        `${target.kind === "raider" ? "RAIDER DISABLED" : "BARREL CLEARED"}  /  +${pts}`,
        1.15,
      );
      this.particles(to.x, to.y, to.z, 8, [0.24, 0.16, 0.095], true);
    }
  }
  private gameOver() {
    this.status = "gameover";
    this.input.enabled = false;
    this.input.reset();
    this.newRecord = Math.floor(this.score) > this.best;
    this.saveBest();
    this.updateAudio();
    this.sendHud();
    this.needsFrame = true;
  }
  saveBest() {
    this.best = Math.max(this.best, Math.floor(this.score));
    try {
      localStorage.setItem("wasteland-fury-best", String(this.best));
    } catch {
      /* Storage is optional. */
    }
  }
  private step(dt: number) {
    this.t += dt;
    this.timeSinceStart += dt;
    this.hitTime = Math.max(0, this.hitTime - dt);
    this.hitShake = Math.max(0, this.hitShake - dt);
    this.msgTime = Math.max(0, this.msgTime - dt);
    const input = this.input,
      throttle = input.throttle,
      held = input.nitro;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.flashTime = Math.max(0, this.flashTime - dt);
    this.pulse.visible = this.flashTime > 0;
    if (input.takeShot() && this.fireCooldown === 0) this.firePulse();
    if (!held || this.nitro > 23) this.exhausted = false;
    this.boosting =
      held && !this.exhausted && this.nitro > 0.2 && throttle >= 0;
    this.nitro = clamp(this.nitro + (this.boosting ? -19 : 2.9) * dt, 0, 100);
    if (this.nitro < 0.21) this.exhausted = true;
    this.steering = approach(this.steering, input.steer, 7.6, dt);
    const offset = this.x - routeX(-this.z);
    this.offroad = Math.abs(offset) > 10.5;
    const wet = groundHeight(this.x, this.z) < LAKE_Y;
    const cruise = Math.min(51, 24 + (this.level - 1) * 3.3);
    let target =
      throttle < 0
        ? 0
        : throttle > 0
          ? cruise * 1.27
          : this.settings.autoGas
            ? cruise
            : 0;
    if (this.boosting) target = Math.max(target, cruise) * 1.56;
    if (this.offroad) target *= 0.69;
    if (wet) target *= 0.6;
    const acc =
      throttle < 0
        ? 26
        : target > this.speed
          ? this.boosting
            ? 20
            : 11
          : this.settings.autoGas
            ? 8
            : 4;
    this.speed += clamp(target - this.speed, -acc * dt, acc * dt);
    if (this.speed < 0.03) this.speed = 0;
    const turn = this.steering * this.settings.sensitivity,
      grip = wet ? 0.63 : 1;
    if (this.settings.assist) {
      const centerSteer =
        clamp(-offset * 0.06, -0.52, 0.52) * (1 - Math.abs(this.steering));
      const desired = routeAngle(-this.z + 7) + turn * 0.76 + centerSteer;
      this.yaw = approach(
        this.yaw,
        clamp(desired, -1.24, 1.24),
        Math.min(3.1, this.speed * 0.25) * grip,
        dt,
      );
    } else
      this.yaw = clamp(
        this.yaw + turn * Math.min(this.speed / 5, 1) * 1.38 * grip * dt,
        -1.28,
        1.28,
      );
    const ds = this.speed * dt,
      dz = ds * Math.cos(this.yaw);
    this.z -= dz;
    this.x = clampDrivingX(this.x + ds * Math.sin(this.yaw), this.z);
    this.meters += ds;
    if (groundHeight(this.x, this.z) < LAKE_Y - 1.1) {
      this.x = routeX(-this.z) + 7;
      this.yaw = routeAngle(-this.z);
      this.speed *= 0.45;
      this.flash("DEEP WATER  /  RECOVERED TO SHORE");
      this.hitTime = 1;
    }
    this.score += ds * (this.boosting ? 1.5 : 0.5);
    const level = 1 + Math.floor(this.meters / 500);
    if (level !== this.level) {
      this.level = level;
      this.flash(
        `SECTOR ${String(level).padStart(2, "0")}  /  ${sectorName(level).toUpperCase()}`,
        2.6,
      );
      this.post.fog.density = Math.min(0.0055, 0.00185 + (level - 1) * 0.00023);
    }
    this.world.update(dt, dz, this.x, this.z, this.speed, this.level, this.t, {
      onHit: this.onHit,
      onPickup: this.onPickup,
      onNearMiss: this.onNearMiss,
    });
    this.terrain.update(this.z);
    this.lake.update(this.z, this.t);
    this.updateRig(dt);
    this.emitDust += ds * (wet ? 0.85 : 0.57);
    while (this.emitDust >= 1) {
      this.emitDust--;
      const side = Math.random() < 0.5 ? -1 : 1,
        c = Math.cos(this.yaw),
        s = Math.sin(this.yaw);
      const x = this.x + side * c - s * 1.55,
        z = this.z + side * s + c * 1.55;
      this.dust.spawn(
        x,
        groundHeight(x, z) + 0.11,
        z,
        side * 0.8 + Math.random() * 0.6,
        wet ? 1.4 + Math.random() * 2 : 0.6 + Math.random() * 1.1,
        1.6,
        wet ? 0.52 : 1.32,
        wet ? 0.74 : 1.5,
        wet ? 0.69 : 0.45,
        wet ? 0.8 : 0.29,
        wet ? 0.81 : 0.17,
        wet ? 1.4 : 2.2,
        1.4,
        wet ? 6 : -0.15,
        wet ? 0.42 : 0.28,
      );
    }
    this.dust.update(dt, 0);
    this.updateCamera(dt);
  }
  private updateRig(dt: number) {
    const p = this.player,
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      heights: number[] = [];
    p.group.rotation.y = -this.yaw;
    for (const w of p.wheels) {
      const x = this.x + w.position.x * c - w.position.z * s,
        z = this.z + w.position.x * s + w.position.z * c;
      heights.push(groundHeight(x, z));
    }
    const mean = heights.reduce((sum, h) => sum + h, 0) / 4;
    this.bodyY = mean;
    p.group.position.set(this.x, mean, this.z);
    const front = (heights[0] + heights[1]) * 0.5,
      rear = (heights[2] + heights[3]) * 0.5;
    const bank = Math.atan2(
        heights[1] + heights[3] - heights[0] - heights[2],
        4.104,
      ),
      pitch = Math.atan2(front - rear, 3.09);
    const load = this.steering * Math.min(0.046, this.speed * 0.0017);
    p.body.rotation.x = approach(
      p.body.rotation.x,
      pitch +
        clamp(((this.speed - this.lastSpeed) / dt) * 0.0006, -0.018, 0.014),
      12,
      dt,
    );
    p.body.rotation.z = approach(p.body.rotation.z, bank + load, 8, dt);
    this.lastSpeed = this.speed;
    this.springV +=
      (-p.body.position.y * 78 -
        this.springV * 13 +
        Math.sin(-this.z * 0.9) * Math.min(this.speed * 0.024, 0.66)) *
      dt;
    p.body.position.y = clamp(
      p.body.position.y + this.springV * dt,
      -0.05,
      0.035,
    );
    p.wheels.forEach((w, i) => {
      w.position.y = heights[i] - mean + w.userData.radius - 0.012;
      w.rotation.x -= (this.speed * dt) / w.userData.radius;
      w.rotation.y = i < 2 ? -this.steering * 0.36 : 0;
      p.contacts[i].position.y = heights[i] - mean + 0.018;
      p.contacts[i].rotation.x = pitch;
      p.contacts[i].rotation.z = bank;
      if (i >= 2)
        this.tracks.stamp(
          this.x + w.position.x * c - w.position.z * s,
          this.z + w.position.x * s + w.position.z * c,
          this.yaw,
          i - 2,
        );
    });
    p.shadow.position.y = groundHeight(this.x, this.z) - mean + 0.025;
    p.shadow.rotation.x = pitch;
    p.shadow.rotation.z = bank;
    p.flameMat.uniforms.uTime.value = this.t;
    p.flameMat.uniforms.uPower.value = this.boosting ? 1 : 0.1;
    const flicker = 0.84 + 0.16 * Math.sin(this.t * 47);
    p.flames.forEach((f, i) => {
      f.visible =
        this.boosting ||
        (this.input.throttle > 0 &&
          this.speed > 12 &&
          Math.sin(this.t * 8.1) > 0.61);
      f.scale.setScalar(this.boosting ? 1.15 : 0.72);
      f.scale.y = (this.boosting ? 1.44 : 0.33) * (flicker + i * 0.06);
    });
    p.coreMat.color.setRGB(
      this.boosting ? 5.5 : 0.52,
      this.boosting ? 0.77 : 0.033,
      0.008,
    );
    this.tailLight.intensity = this.boosting ? 5.3 * flicker : 0.08;
    p.tailMat.color.setRGB(this.input.throttle < 0 ? 2.65 : 1.1, 0.004, 0.001);
    this.sun.target.position.set(this.x, mean, this.z - 9);
    this.sun.position
      .copy(this.sun.target.position)
      .addScaledVector(this.sunDir, 70);
  }
  private updateCamera(dt: number) {
    // Smooth the camera's offset, not its world travel, so speed does not pull it away from the tires.
    this.camera.position.x += this.x - this.cameraAnchor.x;
    this.camera.position.z += this.z - this.cameraAnchor.y;
    this.cameraAnchor.set(this.x, this.z);
    this.cameraYaw = approach(this.cameraYaw, this.yaw, 3.6, dt);
    const c = Math.cos(this.cameraYaw),
      s = Math.sin(this.cameraYaw);
    const launch = Math.max(0, 1 - this.timeSinceStart / 2.2),
      back = (this.boosting ? 8.35 : 7.95) + launch * 0.4;
    const side = 0.62 + 1.5 * launch;
    this.camera.position.x = approach(
      this.camera.position.x,
      this.x - s * back + side * c,
      8.5,
      dt,
    );
    this.camera.position.z = approach(
      this.camera.position.z,
      this.z + c * back + side * s,
      16,
      dt,
    );
    const y = Math.max(
      this.bodyY + 3.05,
      groundHeight(this.camera.position.x, this.camera.position.z) + 1.6,
    );
    this.camera.position.y =
      approach(this.camera.position.y, y, 6.5, dt) +
      Math.sin(this.t * 67) * this.hitShake * 0.12;
    this.camera.lookAt(this.x + s * 5.5, this.bodyY + 1.05, this.z - c * 5.5);
    this.camera.fov = approach(
      this.camera.fov,
      this.boosting ? 66 : 55,
      2.8,
      dt,
    );
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.sky.update(this.camera.position, this.t);
    sharedUniforms.uSunDirView.value
      .copy(this.sunDir)
      .transformDirection(this.camera.matrixWorldInverse);
    sharedUniforms.uSunColor.value.setRGB(1, 0.8, 0.58);
  }
  private sendHud() {
    this.onHud({
      status: this.status,
      score: Math.floor(this.score),
      best: this.best,
      newRecord: this.newRecord,
      level: this.level,
      distance: Math.floor(this.meters),
      speed: Math.round(this.speed * 3.6),
      health: this.armor,
      nitro: this.nitro,
      nitroActive: this.boosting,
      message: this.msgTime > 0 ? this.msg : null,
      fps: this.fps,
      gear: clamp(1 + Math.floor(this.speed / 8), 1, 6),
      sector: sectorName(this.level),
      progress: (this.meters % 500) / 500,
      heading: this.yaw,
      offroad: this.offroad,
    });
  }
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(),
      elapsed = Math.max(0.0001, (now - this.lastT) / 1000);
    this.lastT = now;
    if (this.status !== "playing") {
      if (this.needsFrame && this.status !== "ready") {
        this.render(0);
        this.needsFrame = false;
      }
      return;
    }
    this.dtCarry += Math.min(elapsed, 0.2);
    while (this.dtCarry >= 1 / 60 && this.status === "playing") {
      this.step(1 / 60);
      this.dtCarry -= 1 / 60;
    }
    this.render(Math.min(elapsed, 0.1));
    this.frameCount++;
    this.frameTime += elapsed;
    if (this.frameTime > 1.5) {
      this.fps = Math.round(this.frameCount / this.frameTime);
      this.frameTime = this.frameCount = 0;
      const floor = this.settings.quality === "cinematic" ? 0.88 : 0.58;
      if (this.fps < 21 && this.renderScale > floor) {
        this.renderScale = Math.max(floor, this.renderScale - 0.09);
        this.resize();
      }
    }
    this.hudTime += elapsed;
    if (this.hudTime > 0.09) {
      this.hudTime = 0;
      this.sendHud();
      this.updateAudio();
    }
  };
  private render(dt: number) {
    if (
      !this.software &&
      this.settings.shaders &&
      this.settings.quality === "cinematic" &&
      this.settings.effects.reflections &&
      Math.abs(this.z - this.lastProbeZ) > 320
    )
      this.refreshEnvironment();
    if (this.settings.shaders) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
  private refreshEnvironment() {
    this.player.group.visible =
      this.lake.mesh.visible =
      this.dust.points.visible =
        false;
    this.scene.environment = null;
    this.probe.position.set(this.x, this.bodyY + 1.2, this.z);
    this.probe.update(this.renderer, this.scene);
    this.scene.environment = this.reflection.texture;
    this.player.group.visible =
      this.lake.mesh.visible =
      this.dust.points.visible =
        true;
    this.lastProbeZ = this.z;
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.input.dispose();
    this.saveBest();
    this.audio?.a.stop();
    this.audio?.b.stop();
    if (this.ctx && this.ctx.state !== "closed")
      void this.ctx.close().catch(() => {});
    this.reflection.dispose();
    this.lake.mesh.dispose();
    this.post.dispose();
    this.dust.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material)
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((v) =>
          v.dispose(),
        );
    });
    this.sky.mesh.material.uniforms.uVolume.value.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

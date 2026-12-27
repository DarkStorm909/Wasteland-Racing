import * as THREE from "three";
import { particleFragment, particleVertex } from "./shaders";
import { createParticleTexture } from "./textures";

/** Simple CPU-simulated, GPU-drawn point sprite pool (dust, sparks, splashes, smoke) */
export class Particles {
  readonly points: THREE.Points;
  private capacity: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private color: Float32Array;
  private grow: Float32Array;
  private drag: Float32Array;
  private gravity: Float32Array;
  private alpha: Float32Array;
  private cursor = 0;
  private geo: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(capacity = 1200, pixelRatio = 1) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity).fill(1);
    this.size = new Float32Array(capacity);
    this.color = new Float32Array(capacity * 3);
    this.grow = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) this.pos[i * 3 + 1] = -1000;

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      "aSize",
      new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      "aLife",
      new THREE.BufferAttribute(this.life, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      "aColor",
      new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      "aGrow",
      new THREE.BufferAttribute(this.grow, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      "aAlpha",
      new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.material = new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: {
        uMap: { value: createParticleTexture() },
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setPixelRatio(pr: number) {
    this.material.uniforms.uPixelRatio.value = pr;
  }

  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.capacity; i++) this.pos[i * 3 + 1] = -10000;
    this.geo.attributes.aLife.needsUpdate = true;
    this.geo.attributes.position.needsUpdate = true;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    r: number,
    g: number,
    b: number,
    grow = 1.5,
    drag = 1.0,
    gravity = 0,
    alpha = 0.6,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = 1;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.color[i * 3] = r;
    this.color[i * 3 + 1] = g;
    this.color[i * 3 + 2] = b;
    this.grow[i] = grow;
    this.drag[i] = drag;
    this.gravity[i] = gravity;
    this.alpha[i] = alpha;
  }

  /** @param scrollDz how far the world moved this frame (particles ride with the ground) */
  update(dt: number, scrollDz: number) {
    const n = this.capacity;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt / this.maxLife[i];
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.pos[i * 3 + 1] = -1000;
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.gravity[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt + scrollDz;
      if (this.pos[i * 3 + 1] < 0.05 && this.gravity[i] > 0) {
        this.pos[i * 3 + 1] = 0.05;
        this.vel[i * 3 + 1] *= -0.3;
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aLife as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aGrow as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.material.uniforms.uMap.value.dispose();
    this.material.dispose();
  }
}

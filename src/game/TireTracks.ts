import * as THREE from "three";
import { groundHeight } from "./Landscape";

export class TireTracks {
  mesh: THREE.Mesh;
  private head = 0;
  private last: ({ x: number; z: number } | null)[] = [null, null];
  private array = new Float32Array(6 * 3 * 740);
  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BufferGeometry();
    const stamp = document.createElement("canvas");
    stamp.width = 48;
    stamp.height = 72;
    const ctx = stamp.getContext("2d")!;
    ctx.fillStyle = "rgba(255,255,255,.25)";
    ctx.fillRect(4, 0, 40, 72);
    ctx.fillStyle = "#fff";
    for (let i = -1; i < 5; i++)
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(24 + side * 10, i * 18 + 9);
        ctx.rotate(side * 0.37);
        ctx.fillRect(-8, -3, 16, 6);
        ctx.restore();
      }
    const tread = new THREE.CanvasTexture(stamp);
    tread.anisotropy = 6;
    const uv = new Float32Array(740 * 12);
    for (let i = 0; i < 740; i++)
      uv.set([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1], i * 12);
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    this.array.fill(-10000);
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(this.array, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: "#463325",
        map: tread,
        opacity: 0.37,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  stamp(x: number, z: number, angle: number, index: number) {
    const prev = this.last[index];
    if (prev && Math.hypot(x - prev.x, z - prev.z) < 0.42) return;
    if (prev && Math.hypot(x - prev.x, z - prev.z) < 6) {
      const dx = Math.cos(angle) * 0.168,
        dz = Math.sin(angle) * 0.168;
      const pts = [
        [prev.x - dx, prev.z - dz],
        [prev.x + dx, prev.z + dz],
        [x - dx, z - dz],
        [x - dx, z - dz],
        [prev.x + dx, prev.z + dz],
        [x + dx, z + dz],
      ];
      pts.forEach(([xx, zz], i) =>
        this.array.set(
          [xx, groundHeight(xx, zz) + 0.023, zz],
          this.head * 18 + i * 3,
        ),
      );
      this.head = (this.head + 1) % 740;
      this.mesh.geometry.attributes.position.needsUpdate = true;
    }
    this.last[index] = { x, z };
  }
  reset() {
    this.array.fill(-10000);
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.last = [null, null];
  }
}

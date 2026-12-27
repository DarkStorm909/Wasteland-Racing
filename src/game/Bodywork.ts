import * as THREE from "three";

// Continuous cross-sections shape the fastback's shoulders around the wheel wells.
export function fastbackShell() {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const count = 112,
    ringSize = 20;
  for (let i = 0; i <= count; i++) {
    const z = -2.6 + (i / count) * 5.14;
    const front = Math.exp(-((z + 1.54) ** 2) / 0.61),
      rear = Math.exp(-((z - 1.55) ** 2) / 0.7);
    const end = Math.max(0, Math.abs(z) - 2.1);
    const w = 1.0 + 0.124 * front + 0.168 * rear - end * 0.105;
    const crown = 1.095 + 0.086 * front + 0.14 * rear - end * 0.16;
    let floor = 0.365;
    for (const [center, r, h] of [
      [-1.54, 0.592, 0.487],
      [1.55, 0.641, 0.533],
    ]) {
      const d = Math.abs(z - center);
      if (d < r) floor = Math.max(floor, h + Math.sqrt(r * r - d * d));
    }
    const sideMid = floor + (crown - floor) * 0.67;
    const half = [
      [0, 0.355],
      [w * 0.81, 0.355],
      [w * 0.917, floor],
      [w * 0.975, floor + 0.018],
      [w, sideMid - 0.025],
      [w * 1.009, sideMid],
      [w * 1.004, crown - 0.053],
      [w * 0.971, crown + 0.004],
      [w * 0.872, crown + 0.034],
      [w * 0.71, crown + 0.004],
    ];
    const ring = [
      ...half,
      [0, crown - 0.01],
      ...half
        .slice(1)
        .reverse()
        .map(([x, y]) => [-x, y]),
    ];
    for (let j = 0; j < ringSize; j++) {
      pos.push(ring[j][0], ring[j][1], z);
      uv.push((j / ringSize) * 2, z * 0.42);
      if (i < count) {
        const a = i * ringSize + j,
          b = i * ringSize + ((j + 1) % ringSize);
        index.push(a, b, a + ringSize, b, b + ringSize, a + ringSize);
      }
    }
  }
  for (let j = 1; j < ringSize - 1; j++) {
    index.push(0, j + 1, j);
    const n = count * ringSize;
    index.push(n, n + j, n + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

let badge: THREE.CanvasTexture | undefined;
export function registrationPlate() {
  if (!badge) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 84;
    const x = c.getContext("2d")!;
    x.fillStyle = "#272a26";
    x.fillRect(0, 0, 256, 84);
    x.strokeStyle = "#a79c83";
    x.lineWidth = 3;
    x.strokeRect(4, 4, 248, 76);
    x.textAlign = "center";
    x.fillStyle = "#e4d9bd";
    x.font = "bold 41px monospace";
    x.fillText("WF - 01", 128, 64);
    x.font = "11px monospace";
    x.fillText("D E A D W A T E R", 128, 20);
    for (const xx of [12, 244])
      for (const yy of [12, 72]) {
        x.fillStyle = "#817a69";
        x.beginPath();
        x.arc(xx, yy, 3, 0, Math.PI * 2);
        x.fill();
      }
    badge = new THREE.CanvasTexture(c);
    badge.colorSpace = THREE.SRGBColorSpace;
    badge.anisotropy = 4;
  }
  return new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.158),
    new THREE.MeshStandardMaterial({
      map: badge,
      roughness: 0.49,
      metalness: 0.38,
    }),
  );
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CARS, GUNS, GADGETS, RACE_TRACKS, RIVAL_BASES } from './data.js';
import { createProceduralTextures } from './textures.js';
import { buildCarMesh } from './carBuilder.js';
import { sfx } from './audio.js';

export function terrainHeight(x, z) {
  // Flat oasis basin around (110, 40)
  const dx = x - 110;
  const dz = z - 40;
  const oasisDist = Math.sqrt(dx * dx + dz * dz);
  const oasisDip = oasisDist < 90 ? -Math.max(0, 1 - oasisDist / 90) * 6.5 : 0;

  // Keep central spawn area relatively flat
  const centerDist = Math.sqrt(x * x + z * z);
  const flatMask = Math.min(1, Math.max(0, (centerDist - 40) / 140));

  const dunes =
    (Math.sin(x * 0.012) * Math.cos(z * 0.011) * 4.2 +
      Math.sin(x * 0.029 + z * 0.021) * 1.4) *
    flatMask;
  return dunes + oasisDip;
}

export class WastelandEngine {
  constructor(container, callbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.textures = createProceduralTextures();
    this.mode = 'menu'; // 'menu' | 'openworld' | 'race'
    this.activeTrackIndex = 0;

    this.selectedCarId = CARS[0].id;
    this.selectedGunId = GUNS[0].id;
    this.selectedGadgetId = GADGETS[0].id;

    this.input = {
      forward: 0,
      turn: 0,
      nitro: false,
      fire: false,
      gadget: false,
      brake: false
    };

    this.entities = [];
    this.projectiles = [];
    this.particles = [];
    this.crates = [];
    this.bases = [];
    this.oilSlicks = [];
    this.checkpoints = [];
    this.raceGroup = new THREE.Group();
    this.worldGroup = new THREE.Group();

    this.clock = new THREE.Clock();
    this.time = 0;
    this.paused = false;

    this.initRenderer();
    this.initScene();
    this.buildTerrain();
    this.buildOasisWater();
    this.buildEnvironmentProps();
    this.spawnPlayer();

    this.scene.add(this.worldGroup);
    this.scene.add(this.raceGroup);

    window.addEventListener('resize', () => this.onResize());
    this.loop();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc98c5b);
    this.scene.fog = new THREE.FogExp2(0xd69660, 0.0022);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 1600);
    this.camera.position.set(0, 12, 22);

    // Post-processing with Emissive Bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.52,
      0.42,
      0.82
    );
    this.composer.addPass(this.bloomPass);
  }

  initScene() {
    // Hemisphere ambient fill (sky warm orange vs ground dark umber)
    const hemi = new THREE.HemisphereLight(0xffe1b8, 0x5c361c, 0.72);
    this.scene.add(hemi);

    // Soft Directional Sun Shadow light
    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.1);
    this.sunLight.position.set(140, 190, 90);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 520;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Glowing Sun disc for volumetric atmosphere
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(28, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xffdd99 })
    );
    sunDisc.position.set(420, 320, -480);
    this.scene.add(sunDisc);
  }

  buildTerrain() {
    const size = 1400;
    const segs = 120;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.sandMap,
      normalMap: this.textures.sandNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.textures.sandRough,
      roughness: 0.92,
      metalness: 0.04
    });

    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  buildOasisWater() {
    // Reflective Oasis Lake with animated Caustics texture
    const waterGeo = new THREE.CircleGeometry(82, 48);
    waterGeo.rotateX(-Math.PI / 2);

    this.causticsTex = this.textures.causticsMap;
    this.causticsTex.repeat.set(8, 8);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x16808a,
      emissive: 0x0c4c57,
      emissiveMap: this.causticsTex,
      emissiveIntensity: 0.9,
      roughness: 0.08,
      metalness: 0.85,
      transparent: true,
      opacity: 0.88
    });

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(110, -2.1, 40);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // Sandy rim ring around oasis
    const rimGeo = new THREE.RingGeometry(74, 92, 48);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x997044,
      roughness: 0.95
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(110, -1.9, 40);
    this.scene.add(rim);
  }

  buildEnvironmentProps() {
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.rockMap,
      normalMap: this.textures.rockNormal,
      normalScale: new THREE.Vector2(1.8, 1.8),
      aoMap: this.textures.rockAOMap,
      aoMapIntensity: 0.85,
      roughness: 0.88,
      metalness: 0.08
    });

    // Scatter cracked boulders around open world
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    for (let i = 0; i < 85; i++) {
      const angle = (i * 2.3999) % (Math.PI * 2);
      const dist = 65 + ((i * 19) % 480);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Avoid oasis center
      if (Math.hypot(x - 110, z - 40) < 95) continue;

      const s = 3 + ((i * 7) % 10);
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(s * 1.2, s * 0.85, s);
      rock.position.set(x, terrainHeight(x, z) + s * 0.35, z);
      rock.rotation.set(i * 0.3, i * 1.1, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    // Scattered wasteland pillars / ruins
    const pillarGeo = new THREE.BoxGeometry(4, 18, 4);
    for (let i = 0; i < 16; i++) {
      const x = Math.cos(i * 0.78) * (160 + (i % 3) * 90);
      const z = Math.sin(i * 0.78) * (160 + (i % 2) * 110);
      if (Math.hypot(x - 110, z - 40) < 95) continue;
      const p = new THREE.Mesh(pillarGeo, rockMat);
      p.position.set(x, terrainHeight(x, z) + 8, z);
      p.rotation.y = i * 0.4;
      p.castShadow = true;
      p.receiveShadow = true;
      this.scene.add(p);
    }
  }

  getCarDef(id = this.selectedCarId) {
    return CARS.find((c) => c.id === id) || CARS[0];
  }
  getGunDef(id = this.selectedGunId) {
    return GUNS.find((g) => g.id === id) || GUNS[0];
  }
  getGadgetDef(id = this.selectedGadgetId) {
    return GADGETS.find((g) => g.id === id) || GADGETS[0];
  }

  spawnPlayer() {
    if (this.player) {
      this.scene.remove(this.player.visual.group);
    }
    const carDef = this.getCarDef();
    const gunDef = this.getGunDef();
    const visual = buildCarMesh(carDef, gunDef, this.textures);
    this.scene.add(visual.group);

    this.player = {
      team: 'player',
      carDef,
      gunDef,
      visual,
      pos: new THREE.Vector3(0, terrainHeight(0, 0), 0),
      yaw: 0,
      speed: 0,
      hp: carDef.maxHp,
      maxHp: carDef.maxHp,
      nitro: carDef.nitroCap,
      maxNitro: carDef.nitroCap,
      fireCd: 0,
      gadgetCd: 0,
      shieldTimer: 0,
      overdriveTimer: 0,
      stunTimer: 0,
      steerAngle: 0,
      wheelSpin: 0,
      lap: 1,
      checkpoint: 0,
      finished: false,
      progress: 0
    };
    this.player.visual.group.position.copy(this.player.pos);
  }

  applyLoadout(carId, gunId, gadgetId) {
    this.selectedCarId = carId;
    this.selectedGunId = gunId;
    this.selectedGadgetId = gadgetId;
    if (this.player) {
      const oldPos = this.player.pos.clone();
      const oldYaw = this.player.yaw;
      this.spawnPlayer();
      this.player.pos.copy(oldPos);
      this.player.yaw = oldYaw;
      this.player.visual.group.position.copy(oldPos);
      this.player.visual.group.rotation.y = oldYaw;
    }
  }

  clearDynamicEntities() {
    for (const e of this.entities) this.scene.remove(e.visual.group);
    this.entities = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const c of this.crates) this.scene.remove(c.mesh);
    this.crates = [];
    for (const s of this.oilSlicks) this.scene.remove(s.mesh);
    this.oilSlicks = [];
    while (this.worldGroup.children.length > 0) this.worldGroup.remove(this.worldGroup.children[0]);
    while (this.raceGroup.children.length > 0) this.raceGroup.remove(this.raceGroup.children[0]);
    this.bases = [];
    this.checkpoints = [];
  }

  startOpenWorld() {
    this.mode = 'openworld';
    this.scene.fog.color.setHex(0xd69660);
    this.scene.background.setHex(0xc98c5b);
    this.clearDynamicEntities();
    this.spawnPlayer();
    this.player.pos.set(0, terrainHeight(0, 0), 0);
    this.player.yaw = 0;

    // Spawn 5 Rival Bases
    for (const bDef of RIVAL_BASES) {
      const g = new THREE.Group();
      const by = terrainHeight(bDef.x, bDef.z);
      g.position.set(bDef.x, by, bDef.z);

      // Glowing beacon ring
      const ringGeo = new THREE.RingGeometry(bDef.radius - 2.2, bDef.radius, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: bDef.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.6;
      g.add(ring);

      // Tall laser beacon beam (blooms!)
      const beamMat = new THREE.MeshBasicMaterial({
        color: bDef.color,
        transparent: true,
        opacity: 0.32
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 110, 12), beamMat);
      beam.position.y = 55;
      g.add(beam);

      // Fort tower
      const towerMat = new THREE.MeshStandardMaterial({
        map: this.textures.rockMap,
        normalMap: this.textures.rockNormal,
        roughness: 0.85
      });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 12), towerMat);
      tower.position.set(0, 8, -14);
      tower.castShadow = true;
      g.add(tower);

      this.worldGroup.add(g);

      const baseObj = {
        ...bDef,
        group: g,
        ringMat,
        beamMat,
        conquered: false,
        captureProgress: 0,
        defendersAlive: bDef.defenders
      };
      this.bases.push(baseObj);

      // Spawn defender AI cars
      for (let i = 0; i < bDef.defenders; i++) {
        const a = (i / bDef.defenders) * Math.PI * 2;
        this.spawnAI('enemy', bDef.x + Math.cos(a) * 22, bDef.z + Math.sin(a) * 22, baseObj);
      }
    }

    // Spawn 2 Allied AI Wingmen
    this.spawnAI('ally', -12, 12, null);
    this.spawnAI('ally', 12, 12, null);

    // Spawn Supply Crates for bonus credits & nitro
    const crateGeo = new THREE.BoxGeometry(2.8, 2.8, 2.8);
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0xffcc22,
      emissive: 0xff8800,
      emissiveIntensity: 1.5,
      roughness: 0.35
    });
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 50 + Math.random() * 340;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const m = new THREE.Mesh(crateGeo, crateMat);
      m.position.set(x, terrainHeight(x, z) + 1.8, z);
      m.castShadow = true;
      this.worldGroup.add(m);
      this.crates.push({ mesh: m, pos: m.position, active: true });
    }
  }

  startRace(trackIndex = 0) {
    this.activeTrackIndex = trackIndex;
    const track = RACE_TRACKS[trackIndex] || RACE_TRACKS[0];
    this.mode = 'race';
    this.scene.fog.color.setHex(track.fogColor);
    this.scene.background.setHex(track.fogColor);
    this.clearDynamicEntities();
    this.spawnPlayer();

    const pts = track.points;
    const startPt = pts[0];
    const nextPt = pts[1];
    const startYaw = Math.atan2(startPt[0] - nextPt[0], startPt[1] - nextPt[1]);

    this.player.pos.set(startPt[0], terrainHeight(startPt[0], startPt[1]), startPt[1]);
    this.player.yaw = startYaw;
    this.player.lap = 1;
    this.player.checkpoint = 0;
    this.player.finished = false;
    this.player.progress = 0;

    // Build Checkpoints & Start/Finish Arch
    pts.forEach((p, idx) => {
      const y = terrainHeight(p[0], p[1]);
      const np = pts[(idx + 1) % pts.length];
      const ang = Math.atan2(np[0] - p[0], np[1] - p[1]);

      const cpGroup = new THREE.Group();
      cpGroup.position.set(p[0], y, p[1]);
      cpGroup.rotation.y = ang;

      if (idx === 0) {
        // Checkered Start / Finish Line
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(34, 4.5),
          new THREE.MeshBasicMaterial({ map: this.textures.checkerMap, side: THREE.DoubleSide })
        );
        banner.position.y = 11.5;
        cpGroup.add(banner);

        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(34, 5),
          new THREE.MeshBasicMaterial({ map: this.textures.checkerMap, side: THREE.DoubleSide })
        );
        strip.rotation.x = -Math.PI / 2;
        strip.position.y = 0.25;
        cpGroup.add(strip);
      }

      const poleMat = new THREE.MeshStandardMaterial({
        color: idx === 0 ? 0xffffff : 0xffaa00,
        emissive: idx === 0 ? 0xff4422 : 0xff8800,
        emissiveIntensity: idx === 0 ? 1.8 : 1.1
      });
      for (const sx of [-17, 17]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 14, 8), poleMat);
        pole.position.set(sx, 7, 0);
        cpGroup.add(pole);
      }

      this.raceGroup.add(cpGroup);
      this.checkpoints.push({ x: p[0], z: p[1], idx, radius: 26 });
    });

    // Spawn 5 Rival Racers
    for (let i = 0; i < 5; i++) {
      const offsetSide = (i % 2 === 0 ? 1 : -1) * (5 + Math.floor(i / 2) * 3.5);
      const offsetBack = 8 + i * 3;
      const rx = startPt[0] + Math.cos(startYaw) * offsetSide + Math.sin(startYaw) * offsetBack;
      const rz = startPt[1] - Math.sin(startYaw) * offsetSide + Math.cos(startYaw) * offsetBack;
      const ai = this.spawnAI('enemy', rx, rz, null, true, track.aiSpeedMult * (0.9 + i * 0.045));
      ai.yaw = startYaw;
      ai.checkpoint = 0;
      ai.lap = 1;
      ai.progress = 0;
    }
  }

  spawnAI(team, x, z, baseRef = null, isRacer = false, speedMult = 1.0) {
    const carDef = CARS[Math.floor(Math.random() * Math.min(CARS.length, isRacer ? 6 : 4))];
    const gunDef = GUNS[Math.floor(Math.random() * (team === 'ally' ? 4 : 3))];
    const tint = team === 'ally' ? 0x33dd88 : isRacer ? carDef.color : 0x8f2424;
    const visual = buildCarMesh(carDef, gunDef, this.textures, tint);
    visual.group.position.set(x, terrainHeight(x, z), z);
    this.scene.add(visual.group);

    const entity = {
      team,
      carDef,
      gunDef,
      visual,
      pos: new THREE.Vector3(x, terrainHeight(x, z), z),
      yaw: Math.random() * Math.PI * 2,
      speed: 0,
      hp: team === 'ally' ? carDef.maxHp * 1.4 : carDef.maxHp * (isRacer ? 1.2 : 0.78),
      maxHp: carDef.maxHp,
      fireCd: Math.random() * 1.5,
      stunTimer: 0,
      baseRef,
      isRacer,
      speedMult,
      checkpoint: 0,
      lap: 1,
      progress: 0,
      wheelSpin: 0
    };
    this.entities.push(entity);
    return entity;
  }

  spawnProjectile(owner, origin, dir, gunDef) {
    const count = gunDef.pellets || 1;
    for (let i = 0; i < count; i++) {
      const d = dir.clone();
      d.x += (Math.random() - 0.5) * gunDef.spread;
      d.z += (Math.random() - 0.5) * gunDef.spread;
      d.normalize();

      const size = gunDef.type === 'rocket' ? 0.55 : gunDef.type === 'rail' ? 0.35 : 0.25;
      const geo =
        gunDef.type === 'rail' || gunDef.type === 'laser'
          ? new THREE.CylinderGeometry(size * 0.4, size * 0.4, 3.6, 6).rotateX(Math.PI / 2)
          : new THREE.SphereGeometry(size, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ color: gunDef.color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      mesh.lookAt(origin.clone().add(d));
      this.scene.add(mesh);

      this.projectiles.push({
        team: owner.team,
        mesh,
        pos: origin.clone(),
        vel: d.multiplyScalar(gunDef.speed),
        life: 2.2,
        damage: gunDef.damage,
        splash: gunDef.splash || 0,
        color: gunDef.color
      });
    }
    if (owner === this.player) sfx.shoot(gunDef.type);
  }

  spawnParticles(pos, color, count = 10, speed = 14) {
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          Math.random() * speed * 0.7 + 3,
          (Math.random() - 0.5) * speed
        ),
        life: 0.4 + Math.random() * 0.45
      });
    }
  }

  activateGadget() {
    if (!this.player || this.player.gadgetCd > 0) return;
    const g = this.getGadgetDef();
    this.player.gadgetCd = g.cooldown;
    sfx.gadget();

    if (g.id === 'emp') {
      this.spawnParticles(this.player.pos, 0x44ccff, 24, 28);
      for (const e of this.entities) {
        if (e.team === 'enemy' && e.pos.distanceTo(this.player.pos) < 55) {
          e.stunTimer = 4.5;
          e.hp -= 25;
        }
      }
    } else if (g.id === 'repair') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.45);
      this.spawnParticles(this.player.pos, 0x44ff77, 16, 10);
    } else if (g.id === 'shield') {
      this.player.shieldTimer = 6.0;
    } else if (g.id === 'overdrive') {
      this.player.overdriveTimer = 6.0;
      this.player.nitro = this.player.maxNitro;
    } else if (g.id === 'oil') {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(5.5, 16).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85 })
      );
      mesh.position.set(this.player.pos.x, terrainHeight(this.player.pos.x, this.player.pos.z) + 0.2, this.player.pos.z);
      this.scene.add(mesh);
      this.oilSlicks.push({ mesh, pos: mesh.position, life: 16 });
    } else if (g.id === 'airstrike') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.cos(a), 0.05, Math.sin(a));
        this.spawnProjectile(this.player, this.player.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), dir, {
          speed: 95,
          damage: 48,
          splash: 12,
          color: 0xff4422,
          type: 'rocket',
          spread: 0
        });
      }
    }
  }

  updatePlayer(dt) {
    const p = this.player;
    if (!p || this.mode === 'menu') return;

    p.fireCd = Math.max(0, p.fireCd - dt);
    p.gadgetCd = Math.max(0, p.gadgetCd - dt);
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);

    p.visual.shieldMesh.visible = p.shieldTimer > 0;
    if (this.input.gadget) {
      this.activateGadget();
      this.input.gadget = false;
    }

    const boostActive = this.input.nitro && p.nitro > 2 && p.stunTimer <= 0;
    if (boostActive) {
      p.nitro = Math.max(0, p.nitro - dt * 28);
      if (Math.random() < 0.2) sfx.nitro();
    } else {
      p.nitro = Math.min(p.maxNitro, p.nitro + dt * 9.5);
    }

    const speedMult = (boostActive ? 1.48 : 1.0) * (p.overdriveTimer > 0 ? 1.38 : 1.0);
    const maxSpeed = p.carDef.speed * speedMult;
    const accel = p.carDef.accel * speedMult;

    if (p.stunTimer <= 0) {
      if (this.input.forward > 0) p.speed = Math.min(maxSpeed, p.speed + accel * dt);
      else if (this.input.forward < 0) p.speed = Math.max(-maxSpeed * 0.45, p.speed - accel * 0.9 * dt);
      else p.speed *= Math.pow(0.28, dt);

      if (this.input.brake) p.speed *= Math.pow(0.08, dt);
    } else {
      p.speed *= Math.pow(0.2, dt);
    }

    const turnStrength = p.carDef.handling * (Math.abs(p.speed) > 1 ? Math.sign(p.speed) : 0) * Math.min(1, Math.abs(p.speed) / 14);
    p.yaw -= this.input.turn * turnStrength * dt;

    const fwd = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    p.pos.addScaledVector(fwd, p.speed * dt);

    // Clamp to giant world bounds
    p.pos.x = Math.max(-640, Math.min(640, p.pos.x));
    p.pos.z = Math.max(-640, Math.min(640, p.pos.z));
    p.pos.y = terrainHeight(p.pos.x, p.pos.z);

    p.visual.group.position.copy(p.pos);
    p.visual.group.rotation.y = p.yaw;

    // Wheels spin & steer
    p.steerAngle = THREE.MathUtils.lerp(p.steerAngle, -this.input.turn * 0.48, dt * 10);
    p.wheelSpin -= p.speed * dt * 0.8;
    for (const w of p.visual.wheels) {
      if (w.front) w.pivot.rotation.y = p.steerAngle;
      w.tire.rotation.x = p.wheelSpin;
      w.rim.rotation.x = p.wheelSpin;
    }

    // Nitro flames glow
    for (const f of p.visual.flames) {
      f.visible = boostActive || p.overdriveTimer > 0;
      if (f.visible) f.scale.set(1, 0.75 + Math.random() * 0.65, 1);
    }

    // Dust trail
    if (Math.abs(p.speed) > 16 && Math.random() < 0.35) {
      const back = p.pos.clone().addScaledVector(fwd, -2.8);
      back.y += 0.3;
      this.spawnParticles(back, 0xd9a870, 1, 3);
    }

    // Mounted gun firing (auto-aim slightly toward nearest enemy in front)
    if (this.input.fire && p.fireCd <= 0) {
      const fireRate = p.overdriveTimer > 0 ? p.gunDef.fireRate * 0.52 : p.gunDef.fireRate;
      p.fireCd = fireRate;
      const aimDir = fwd.clone();
      let bestDist = 110;
      for (const e of this.entities) {
        if (e.team !== 'enemy') continue;
        const toE = e.pos.clone().sub(p.pos);
        const dist = toE.length();
        if (dist < bestDist && toE.normalize().dot(fwd) > 0.72) {
          bestDist = dist;
          aimDir.copy(toE);
        }
      }
      const muzzle = p.pos.clone().add(new THREE.Vector3(0, 2.35, 0)).addScaledVector(fwd, 1.4);
      this.spawnProjectile(p, muzzle, aimDir, p.gunDef);
    }

    // Respawn on defeat
    if (p.hp <= 0) {
      this.spawnParticles(p.pos, 0xff5500, 28, 22);
      sfx.explosion();
      p.hp = p.maxHp;
      p.speed = 0;
      if (this.mode === 'openworld') {
        p.pos.set(0, terrainHeight(0, 0), 0);
      }
    }

    // Camera follow
    const camOffset = new THREE.Vector3(Math.sin(p.yaw) * 16.5, 7.6, Math.cos(p.yaw) * 16.5);
    const desiredCam = p.pos.clone().add(camOffset);
    this.camera.position.lerp(desiredCam, Math.min(1, dt * 6.5));
    const lookTarget = p.pos.clone().addScaledVector(fwd, 10);
    lookTarget.y += 2.2;
    this.camera.lookAt(lookTarget);

    // Move directional shadow frustum with player
    this.sunLight.position.set(p.pos.x + 110, 175, p.pos.z + 80);
    this.sunLight.target.position.copy(p.pos);
  }

  updateAI(dt) {
    const track = RACE_TRACKS[this.activeTrackIndex];

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.hp <= 0) {
        this.spawnParticles(e.pos, 0xff6600, 20, 18);
        sfx.explosion();
        this.scene.remove(e.visual.group);
        this.entities.splice(i, 1);

        if (e.team === 'enemy') {
          this.callbacks.onCreditGain?.(e.isRacer ? 120 : 180, e.isRacer ? 'Rival Wrecked' : 'Raider Destroyed');
          if (e.baseRef) e.baseRef.defendersAlive = Math.max(0, e.baseRef.defendersAlive - 1);
        }
        continue;
      }

      e.fireCd = Math.max(0, e.fireCd - dt);
      e.stunTimer = Math.max(0, e.stunTimer - dt);

      // Determine target
      let targetPos = this.player.pos;
      if (e.isRacer && track) {
        const cp = track.points[e.checkpoint];
        targetPos = new THREE.Vector3(cp[0], terrainHeight(cp[0], cp[1]), cp[1]);
        if (Math.hypot(e.pos.x - cp[0], e.pos.z - cp[1]) < 26) {
          e.checkpoint = (e.checkpoint + 1) % track.points.length;
          if (e.checkpoint === 0) e.lap++;
          e.progress = e.lap * 100 + e.checkpoint;
        }
      } else if (e.team === 'ally') {
        let nearest = null;
        let bd = 120;
        for (const o of this.entities) {
          if (o.team === 'enemy') {
            const d = o.pos.distanceTo(e.pos);
            if (d < bd) {
              bd = d;
              nearest = o;
            }
          }
        }
        if (nearest) targetPos = nearest.pos;
        else targetPos = this.player.pos.clone().add(new THREE.Vector3(14, 0, 14));
      } else if (e.baseRef && e.pos.distanceTo(this.player.pos) > 130) {
        targetPos = new THREE.Vector3(e.baseRef.x, terrainHeight(e.baseRef.x, e.baseRef.z), e.baseRef.z);
      }

      // Steer towards target
      const dx = targetPos.x - e.pos.x;
      const dz = targetPos.z - e.pos.z;
      const desiredYaw = Math.atan2(-dx, -dz);
      let diff = desiredYaw - e.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      if (e.stunTimer <= 0) {
        e.yaw += Math.sign(diff) * Math.min(Math.abs(diff), 2.1 * dt);
        const topSpd = (e.isRacer ? this.player.carDef.speed * e.speedMult : e.carDef.speed * 0.72);
        const dist = Math.hypot(dx, dz);
        const desiredSpd = dist < 14 && e.team === 'ally' ? 0 : topSpd;
        e.speed = THREE.MathUtils.lerp(e.speed, desiredSpd, dt * 2.5);
      } else {
        e.speed *= Math.pow(0.15, dt);
      }

      const fwd = new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw));
      e.pos.addScaledVector(fwd, e.speed * dt);
      e.pos.y = terrainHeight(e.pos.x, e.pos.z);
      e.visual.group.position.copy(e.pos);
      e.visual.group.rotation.y = e.yaw;

      e.wheelSpin -= e.speed * dt * 0.8;
      for (const w of e.visual.wheels) w.tire.rotation.x = e.wheelSpin;

      // Oil slick stun
      for (const s of this.oilSlicks) {
        if (e.team === 'enemy' && e.pos.distanceTo(s.pos) < 5.5) {
          e.stunTimer = 2.0;
        }
      }

      // AI Shooting
      if (e.stunTimer <= 0 && e.fireCd <= 0) {
        const fireTarget = e.team === 'enemy' ? this.player : targetPos;
        const tPos = e.team === 'enemy' ? fireTarget.pos : targetPos;
        const dist = e.pos.distanceTo(tPos);
        if (dist < 85 && (e.team === 'enemy' || targetPos !== this.player.pos)) {
          e.fireCd = e.team === 'ally' ? 0.55 : 0.95;
          const dir = tPos.clone().sub(e.pos).normalize();
          this.spawnProjectile(e, e.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), dir, e.gunDef);
        }
      }
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);

      let hit = false;
      if (pr.team === 'player' || pr.team === 'ally') {
        for (const e of this.entities) {
          if (e.team === 'enemy' && e.pos.distanceTo(pr.pos) < 3.6) {
            e.hp -= pr.damage;
            hit = true;
            this.spawnParticles(pr.pos, pr.color, 6, 10);
            break;
          }
        }
      } else if (this.player && this.player.pos.distanceTo(pr.pos) < 3.2) {
        if (this.player.shieldTimer <= 0) this.player.hp -= pr.damage * 0.65;
        hit = true;
        this.spawnParticles(pr.pos, pr.color, 5, 8);
      }

      if (hit || pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  updateOpenWorld(dt) {
    if (this.mode !== 'openworld') return;

    // Supply crates pickup
    for (const c of this.crates) {
      if (!c.active) continue;
      c.mesh.rotation.y += dt * 1.6;
      if (this.player.pos.distanceTo(c.pos) < 5.5) {
        c.active = false;
        c.mesh.visible = false;
        this.player.nitro = this.player.maxNitro;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
        this.callbacks.onCreditGain?.(150, 'Supply Crate');
        sfx.gadget();
      }
    }

    // Rival Base Conquering
    for (const b of this.bases) {
      if (b.conquered) continue;
      const dist = Math.hypot(this.player.pos.x - b.x, this.player.pos.z - b.z);
      if (dist < b.radius) {
        const rate = b.defendersAlive === 0 ? 36 : 10;
        b.captureProgress = Math.min(100, b.captureProgress + rate * dt);
        if (b.captureProgress >= 100) {
          b.conquered = true;
          b.ringMat.color.setHex(0x22ff88);
          b.beamMat.color.setHex(0x22ff88);
          sfx.capture();
          this.callbacks.onCreditGain?.(b.reward, `${b.name} Conquered!`);
          // Reward an allied wingman!
          this.spawnAI('ally', b.x, b.z + 16, null);
        }
      }
    }
  }

  updateRace() {
    if (this.mode !== 'race' || !this.player || this.player.finished) return;
    const track = RACE_TRACKS[this.activeTrackIndex];
    const cp = this.checkpoints[this.player.checkpoint];
    if (cp && Math.hypot(this.player.pos.x - cp.x, this.player.pos.z - cp.z) < cp.radius) {
      this.player.checkpoint = (this.player.checkpoint + 1) % this.checkpoints.length;
      if (this.player.checkpoint === 0) {
        this.player.lap++;
        sfx.capture();
        if (this.player.lap > track.laps) {
          this.player.finished = true;
          const pos = this.getRacePosition();
          const reward = Math.round(track.reward * Math.max(0.3, 1.2 - (pos - 1) * 0.2));
          this.callbacks.onRaceFinish?.(pos, reward, track.name);
        }
      }
      this.player.progress = this.player.lap * 100 + this.player.checkpoint;
    }
  }

  getRacePosition() {
    if (!this.player) return 1;
    let rank = 1;
    for (const e of this.entities) {
      if (e.isRacer && e.progress > this.player.progress) rank++;
    }
    return rank;
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vel.y -= 18 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.oilSlicks.length - 1; i >= 0; i--) {
      this.oilSlicks[i].life -= dt;
      if (this.oilSlicks[i].life <= 0) {
        this.scene.remove(this.oilSlicks[i].mesh);
        this.oilSlicks.splice(i, 1);
      }
    }
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  getHUDState() {
    const p = this.player;
    const conquered = this.bases.filter((b) => b.conquered).length;
    const allies = this.entities.filter((e) => e.team === 'ally').length;
    const activeBase = this.bases.find(
      (b) => !b.conquered && Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < b.radius
    );
    return {
      mode: this.mode,
      speed: Math.round(Math.abs(p.speed) * 2.2),
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      nitro: Math.round(p.nitro),
      maxNitro: Math.round(p.maxNitro),
      gadgetCd: Math.ceil(p.gadgetCd),
      lap: p.lap,
      totalLaps: RACE_TRACKS[this.activeTrackIndex]?.laps || 2,
      racePos: this.getRacePosition(),
      conquered,
      totalBases: this.bases.length,
      allies,
      activeBase: activeBase ? { name: activeBase.name, pct: Math.round(activeBase.captureProgress) } : null,
      playerPos: { x: p.pos.x, z: p.pos.z, yaw: p.yaw },
      bases: this.bases.map((b) => ({ x: b.x, z: b.z, conquered: b.conquered })),
      enemies: this.entities.filter((e) => e.team === 'enemy').map((e) => ({ x: e.pos.x, z: e.pos.z }))
    };
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    // Animate water caustics
    if (this.causticsTex) {
      this.causticsTex.offset.x = (this.time * 0.04) % 1;
      this.causticsTex.offset.y = (this.time * 0.025) % 1;
    }

    if (this.mode === 'menu') {
      const a = this.time * 0.25;
      this.camera.position.set(Math.sin(a) * 18, 8.5, Math.cos(a) * 18);
      this.camera.lookAt(0, 1.5, 0);
    } else if (!this.paused) {
      this.updatePlayer(dt);
      this.updateAI(dt);
      this.updateProjectiles(dt);
      this.updateOpenWorld(dt);
      this.updateRace();
      this.updateParticles(dt);
    }

    this.composer.render();
    this.callbacks.onHUDUpdate?.(this.getHUDState());
  }
}

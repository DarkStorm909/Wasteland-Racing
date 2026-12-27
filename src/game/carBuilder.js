import * as THREE from 'three';

export function buildGunTurret(gunDef, textures) {
  const turret = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x33363a,
    roughnessMap: textures.carRoughMap,
    metalnessMap: textures.carMetalMap,
    metalness: 0.85,
    roughness: 0.55
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: gunDef.color,
    emissive: gunDef.color,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.4
  });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.35, 10), baseMat);
  pedestal.position.y = 0.17;
  pedestal.castShadow = true;
  turret.add(pedestal);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.72), baseMat);
  housing.position.set(0, 0.45, 0);
  housing.castShadow = true;
  turret.add(housing);

  if (gunDef.type === 'bullet') {
    for (const sx of [-0.14, 0.14]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8), baseMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx, 0.48, -0.78);
      turret.add(barrel);
    }
  } else if (gunDef.type === 'plasma') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.3, 10), baseMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.48, -0.78);
    turret.add(barrel);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 16), glowMat);
    coil.position.set(0, 0.48, -1.05);
    turret.add(coil);
  } else if (gunDef.type === 'flak') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 1.1, 8), baseMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.48, -0.68);
    turret.add(barrel);
  } else if (gunDef.type === 'rocket') {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.9), baseMat);
    pod.position.set(0, 0.56, -0.15);
    turret.add(pod);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.1), glowMat);
    tip.position.set(0, 0.56, -0.62);
    turret.add(tip);
  } else if (gunDef.type === 'rail') {
    for (const sx of [-0.1, 0.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 1.85), baseMat);
      rail.position.set(sx, 0.48, -0.95);
      turret.add(rail);
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.6), glowMat);
    core.position.set(0, 0.48, -0.95);
    turret.add(core);
  } else {
    // laser
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.22, 1.4, 12), baseMat);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, 0.5, -0.78);
    turret.add(emitter);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), glowMat);
    lens.position.set(0, 0.5, -1.48);
    turret.add(lens);
  }

  return turret;
}

function applyFresnelRim(material, rimColor = 0xffcf99, power = 3.0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(rimColor) };
    shader.uniforms.uRimPower = { value: power };
    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimPower;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 fresnelView = normalize(vViewPosition);
      float fresnelTerm = pow(1.0 - max(dot(normalize(normal), fresnelView), 0.0), uRimPower);
      gl_FragColor.rgb += uRimColor * fresnelTerm * 0.45;
      #include <dithering_fragment>
      `
    );
  };
}

export function buildCarMesh(carDef, gunDef, textures, teamTint = null) {
  const group = new THREE.Group();
  const bodyColor = teamTint !== null ? teamTint : carDef.color;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughnessMap: textures.carRoughMap,
    metalnessMap: textures.carMetalMap,
    metalness: 0.78,
    roughness: 0.55
  });
  applyFresnelRim(bodyMat, teamTint === 0x33dd88 ? 0x66ffaa : 0xffcfa0, 2.8);

  const darkMat = new THREE.MeshStandardMaterial({
    color: carDef.accent,
    roughness: 0.75,
    metalness: 0.45
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x111a22,
    roughness: 0.08,
    metalness: 0.95
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e0e6,
    roughness: 0.14,
    metalness: 0.96
  });

  // Soft Ambient Occlusion contact shadow underneath car
  const aoGeo = new THREE.PlaneGeometry(carDef.width * 1.45, carDef.length * 1.32);
  const aoMat = new THREE.MeshBasicMaterial({
    map: textures.contactAOMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.85
  });
  const aoQuad = new THREE.Mesh(aoGeo, aoMat);
  aoQuad.rotation.x = -Math.PI / 2;
  aoQuad.position.y = 0.05;
  group.add(aoQuad);

  // Main chassis
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(carDef.width, carDef.height * 0.58, carDef.length),
    bodyMat
  );
  chassis.position.y = carDef.wheelSize + carDef.height * 0.25;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Hood / sloped front nose
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(carDef.width * 0.9, carDef.height * 0.3, carDef.length * 0.38),
    bodyMat
  );
  nose.position.set(0, chassis.position.y + carDef.height * 0.05, -carDef.length * 0.36);
  nose.rotation.x = 0.14;
  nose.castShadow = true;
  group.add(nose);

  // Cabin / Rollcage
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(carDef.width * 0.78, carDef.height * 0.52, carDef.length * 0.44),
    darkMat
  );
  cabin.position.set(0, chassis.position.y + carDef.height * 0.48, carDef.length * 0.06);
  cabin.castShadow = true;
  group.add(cabin);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(carDef.width * 0.74, carDef.height * 0.36, 0.12),
    glassMat
  );
  windshield.position.set(0, cabin.position.y + 0.04, cabin.position.z - carDef.length * 0.22);
  windshield.rotation.x = -0.35;
  group.add(windshield);

  // Chrome front bumper / bullbar
  const bumper = new THREE.Mesh(
    new THREE.BoxGeometry(carDef.width * 1.04, 0.24, 0.28),
    chromeMat
  );
  bumper.position.set(0, chassis.position.y - 0.08, -carDef.length * 0.52);
  bumper.castShadow = true;
  group.add(bumper);

  // Rear spoiler for faster cars
  if (carDef.style === 'coupe' || carDef.style === 'futuristic' || carDef.style === 'apex') {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(carDef.width * 1.02, 0.12, 0.48),
      darkMat
    );
    wing.position.set(0, cabin.position.y + 0.25, carDef.length * 0.45);
    wing.castShadow = true;
    group.add(wing);
  }

  // Headlights (emissive for bloom)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffdd,
    emissive: 0xffeebb,
    emissiveIntensity: 3.0
  });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
    hl.position.set(sx * carDef.width * 0.34, chassis.position.y + 0.08, -carDef.length * 0.51);
    group.add(hl);
  }

  // Nitro Exhaust Flames (emissive HDR for UnrealBloomPass)
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x33ccff,
    transparent: true,
    opacity: 0.9
  });
  for (const sx of [-0.55, 0.55]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.5, 8), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx * carDef.width * 0.65, chassis.position.y - 0.04, carDef.length * 0.52);
    group.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5, 8), flameMat.clone());
    flame.rotation.x = Math.PI / 2;
    flame.position.set(sx * carDef.width * 0.65, chassis.position.y - 0.04, carDef.length * 0.52 + 0.85);
    flame.visible = false;
    group.add(flame);
    flames.push(flame);
  }

  // 4 Wheels
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(carDef.wheelSize, carDef.wheelSize, carDef.wheelSize * 0.68, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.92, metalness: 0.1 });
  const rimGeo = new THREE.CylinderGeometry(carDef.wheelSize * 0.52, carDef.wheelSize * 0.52, carDef.wheelSize * 0.72, 8);
  rimGeo.rotateZ(Math.PI / 2);

  const wX = carDef.width * 0.54;
  const wZ = carDef.length * 0.34;
  const positions = [
    [-wX, carDef.wheelSize, -wZ, true],
    [wX, carDef.wheelSize, -wZ, true],
    [-wX, carDef.wheelSize, wZ, false],
    [wX, carDef.wheelSize, wZ, false]
  ];
  for (const [x, y, z, front] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    tire.castShadow = true;
    pivot.add(tire);
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    pivot.add(rim);
    group.add(pivot);
    wheels.push({ pivot, tire, rim, front });
  }

  // Shield bubble (hidden unless Aegis Shield active)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(carDef.length * 0.68, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x44aaff,
      transparent: true,
      opacity: 0.24,
      wireframe: true
    })
  );
  shieldMesh.position.y = carDef.height * 0.9;
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // Turret mount
  const turretMount = new THREE.Group();
  turretMount.position.set(0, cabin.position.y + carDef.height * 0.26, cabin.position.z);
  const turret = buildGunTurret(gunDef, textures);
  turretMount.add(turret);
  group.add(turretMount);

  return {
    group,
    wheels,
    flames,
    turretMount,
    shieldMesh,
    setGun(newGunDef) {
      while (turretMount.children.length > 0) turretMount.remove(turretMount.children[0]);
      turretMount.add(buildGunTurret(newGunDef, textures));
    }
  };
}

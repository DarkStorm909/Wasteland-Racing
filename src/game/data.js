export const CARS = [
  {
    id: 'interceptor',
    name: 'Dust Interceptor',
    role: 'Balanced',
    price: 0,
    color: 0xd96b27,
    accent: 0x3b3f44,
    speed: 62,
    accel: 34,
    handling: 2.35,
    maxHp: 120,
    nitroCap: 100,
    length: 4.6,
    width: 2.2,
    height: 1.25,
    wheelSize: 0.56,
    style: 'coupe'
  },
  {
    id: 'viper',
    name: 'Dune Viper',
    role: 'Speedster',
    price: 1200,
    color: 0xe6a825,
    accent: 0x222222,
    speed: 78,
    accel: 42,
    handling: 2.75,
    maxHp: 95,
    nitroCap: 120,
    length: 4.4,
    width: 2.1,
    height: 1.05,
    wheelSize: 0.52,
    style: 'buggy'
  },
  {
    id: 'ironclad',
    name: 'Ironclad Bruiser',
    role: 'Heavy',
    price: 2000,
    color: 0x6b7075,
    accent: 0x993322,
    speed: 55,
    accel: 28,
    handling: 1.95,
    maxHp: 210,
    nitroCap: 95,
    length: 5.2,
    width: 2.55,
    height: 1.55,
    wheelSize: 0.68,
    style: 'truck'
  },
  {
    id: 'warrig',
    name: 'Chrome War Rig',
    role: 'Juggernaut',
    price: 3800,
    color: 0xb8bec4,
    accent: 0x1a1a1a,
    speed: 58,
    accel: 26,
    handling: 1.85,
    maxHp: 290,
    nitroCap: 130,
    length: 6.0,
    width: 2.75,
    height: 1.8,
    wheelSize: 0.74,
    style: 'rig'
  },
  {
    id: 'phantom',
    name: 'Mirage Phantom',
    role: 'Interceptor',
    price: 5500,
    color: 0x2a8c9e,
    accent: 0xd0e4ea,
    speed: 86,
    accel: 48,
    handling: 2.95,
    maxHp: 145,
    nitroCap: 140,
    length: 4.7,
    width: 2.25,
    height: 0.98,
    wheelSize: 0.54,
    style: 'futuristic'
  },
  {
    id: 'apocalypse',
    name: 'Apocalypse V12',
    role: 'Apex Beast',
    price: 9000,
    color: 0x9c1b1b,
    accent: 0xf2b705,
    speed: 92,
    accel: 52,
    handling: 3.0,
    maxHp: 260,
    nitroCap: 160,
    length: 5.4,
    width: 2.6,
    height: 1.35,
    wheelSize: 0.64,
    style: 'apex'
  }
];

export const GUNS = [
  {
    id: 'vulcan',
    name: 'Vulcan MG',
    price: 0,
    damage: 11,
    fireRate: 0.11,
    speed: 170,
    color: 0xffaa33,
    spread: 0.03,
    type: 'bullet',
    desc: 'Rapid twin-barrel autocannon.'
  },
  {
    id: 'plasma',
    name: 'Plasma Repeater',
    price: 900,
    damage: 20,
    fireRate: 0.18,
    speed: 145,
    color: 0x33eeff,
    spread: 0.02,
    type: 'plasma',
    desc: 'Superheated cyan plasma bolts.'
  },
  {
    id: 'flak',
    name: 'Flak Cannon',
    price: 1600,
    damage: 14,
    fireRate: 0.42,
    speed: 120,
    color: 0xff6600,
    spread: 0.14,
    pellets: 5,
    type: 'flak',
    desc: 'Devastating 5-pellet wasteland scattergun.'
  },
  {
    id: 'rockets',
    name: 'Hellfire Rockets',
    price: 2800,
    damage: 58,
    fireRate: 0.68,
    speed: 98,
    color: 0xff3311,
    spread: 0.02,
    splash: 12,
    type: 'rocket',
    desc: 'Explosive warheads with splash damage.'
  },
  {
    id: 'railgun',
    name: 'Gauss Railgun',
    price: 4500,
    damage: 95,
    fireRate: 0.9,
    speed: 280,
    color: 0xaa66ff,
    spread: 0.0,
    type: 'rail',
    desc: 'Hyper-velocity armor-piercing slug.'
  },
  {
    id: 'beam',
    name: 'Solar Lance',
    price: 7200,
    damage: 18,
    fireRate: 0.06,
    speed: 240,
    color: 0xffee44,
    spread: 0.005,
    type: 'laser',
    desc: 'Melting thermal energy stream.'
  }
];

export const GADGETS = [
  {
    id: 'emp',
    name: 'EMP Pulse',
    price: 0,
    cooldown: 14,
    color: 0x44ccff,
    desc: 'Blasts nearby rivals & stuns their engines.'
  },
  {
    id: 'repair',
    name: 'Nano Repair',
    price: 800,
    cooldown: 18,
    color: 0x44ff77,
    desc: 'Restores 45% hull integrity immediately.'
  },
  {
    id: 'shield',
    name: 'Aegis Shield',
    price: 1500,
    cooldown: 20,
    color: 0x66aaff,
    desc: 'Absorbs incoming fire for 6 seconds.'
  },
  {
    id: 'overdrive',
    name: 'Overdrive Core',
    price: 2400,
    cooldown: 22,
    color: 0xff9900,
    desc: '+45% speed & double fire rate for 6s.'
  },
  {
    id: 'oil',
    name: 'Oil Slick',
    price: 1100,
    cooldown: 10,
    color: 0x222222,
    desc: 'Drops a hazard pool that spins pursuers.'
  },
  {
    id: 'airstrike',
    name: 'Scrap Barrage',
    price: 3600,
    cooldown: 24,
    color: 0xff4433,
    desc: 'Fires a ring of 8 homing mini-rockets.'
  }
];

export const RACE_TRACKS = [
  {
    id: 'canyon',
    name: 'Canyon Run',
    difficulty: 1,
    laps: 2,
    reward: 650,
    fogColor: 0xd99b66,
    aiSpeedMult: 0.78,
    points: [
      [0, 0], [0, -120], [85, -210], [210, -200],
      [280, -80], [230, 60], [110, 120], [0, 95]
    ]
  },
  {
    id: 'saltflats',
    name: 'Salt Flats Blitz',
    difficulty: 2,
    laps: 2,
    reward: 1100,
    fogColor: 0xe6c79c,
    aiSpeedMult: 0.9,
    points: [
      [0, 0], [0, -190], [150, -280], [320, -220],
      [380, -40], [280, 140], [100, 170], [-40, 100]
    ]
  },
  {
    id: 'oasis',
    name: 'Toxic Oasis Loop',
    difficulty: 3,
    laps: 3,
    reward: 1850,
    fogColor: 0xb8a374,
    aiSpeedMult: 1.0,
    points: [
      [-60, 0], [-60, -160], [110, -250], [290, -180],
      [340, 20], [200, 180], [40, 210], [-120, 120]
    ]
  },
  {
    id: 'citadel',
    name: 'Citadel Gauntlet',
    difficulty: 4,
    laps: 3,
    reward: 3200,
    fogColor: 0xc26e45,
    aiSpeedMult: 1.12,
    points: [
      [0, 0], [40, -160], [220, -260], [390, -190],
      [430, 0], [310, 170], [120, 260], [-110, 180], [-120, 40]
    ]
  }
];

export const RIVAL_BASES = [
  { id: 'rust_fort', name: 'Rust Fort', x: 180, z: -180, radius: 42, defenders: 2, reward: 600, color: 0xff4422 },
  { id: 'oil_refinery', name: 'Oil Refinery', x: -240, z: -220, radius: 46, defenders: 3, reward: 900, color: 0xff7700 },
  { id: 'scrap_yard', name: 'Scrap Yard', x: 310, z: 160, radius: 44, defenders: 3, reward: 1100, color: 0xffaa00 },
  { id: 'radio_tower', name: 'Radio Tower', x: -290, z: 210, radius: 48, defenders: 4, reward: 1400, color: 0xee3355 },
  { id: 'iron_citadel', name: 'Iron Citadel', x: 0, z: -420, radius: 58, defenders: 5, reward: 2200, color: 0xcc1111 }
];

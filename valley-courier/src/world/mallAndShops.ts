import * as THREE from 'three';
import { addFixedBoxCollider, type PhysicsContext } from '../physics/physicsWorld';
import type { CharacterGender, Vec3 } from '../types/state';
import { animateHumanoidWalk, buildHumanoidMesh, type HumanoidRig } from './characterMesh';

export interface MallItemSpec {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly price: number;
  readonly consumable: boolean;
}

export const MALL_ENTRY_POS: Vec3 = { x: 0, y: 0, z: 228 };
export const MALL_ENTRY_RADIUS = 5.5;

export const MALL_ITEMS: readonly MallItemSpec[] = [
  {
    id: 'food-pack',
    name: 'Gourmet Meal Box',
    description: '+2 Food items stored at home.',
    price: 18,
    consumable: true,
  },
  {
    id: 'courier-jacket',
    name: 'Pro Courier Jacket',
    description: 'Waterproof valley badge & gear.',
    price: 40,
    consumable: false,
  },
  {
    id: 'football-boots',
    name: 'Pro Stadium Boots',
    description: 'Golden cleats for Valley Stadium.',
    price: 35,
    consumable: false,
  },
  {
    id: 'turbo-tune',
    name: 'Turbo Engine Tune',
    description: '+15% extra driving boost prestige.',
    price: 65,
    consumable: false,
  },
  {
    id: 'city-map',
    name: 'Valley Gold Compass',
    description: 'Deluxe collector navigation charm.',
    price: 50,
    consumable: false,
  },
  {
    id: 'vip-trophy',
    name: 'Valley Legend Trophy',
    description: 'Ultimate Valley Mall souvenir!',
    price: 180,
    consumable: false,
  },
];

interface ShopSpec {
  readonly name: string;
  readonly keeper: string;
  readonly greeting: string;
  readonly gender: CharacterGender;
  readonly x: number;
  readonly z: number;
  readonly facingSouth: boolean;
  readonly awningColor: number;
  readonly wallColor: number;
  readonly shirtColor: number;
}

const SHOP_SPECS: readonly ShopSpec[] = [
  // North row (8 shops facing South toward Mall promenade)
  { name: 'BAKERY', keeper: 'Nora', greeting: 'Fresh mountain sourdough right out of the oven!', gender: 'female', x: -56, z: 196, facingSouth: true, awningColor: 0xc95f3c, wallColor: 0xf4e8d2, shirtColor: 0xe68a5c },
  { name: 'PHARMACY', keeper: 'Dr. Ravi', greeting: 'Stay safe on the steep mountain roads!', gender: 'male', x: -43, z: 196, facingSouth: true, awningColor: 0x2a7d72, wallColor: 0xedf4f4, shirtColor: 0x3b8f83 },
  { name: 'TOY SHOP', keeper: 'Mina', greeting: 'Kids love our wooden valley trucks!', gender: 'female', x: -30, z: 196, facingSouth: true, awningColor: 0xd9a12b, wallColor: 0xf7eed8, shirtColor: 0xe0aa32 },
  { name: 'BOOKSHOP', keeper: 'Arthur', greeting: 'Maps, novels, and courier guidebooks inside!', gender: 'male', x: -17, z: 196, facingSouth: true, awningColor: 0x465d78, wallColor: 0xe8e2d5, shirtColor: 0x4c6887 },
  { name: 'CAFE', keeper: 'Elena', greeting: 'Hot espresso ready between deliveries!', gender: 'female', x: 17, z: 196, facingSouth: true, awningColor: 0x6b4730, wallColor: 0xf2e6d5, shirtColor: 0x7d553a },
  { name: 'FLOWERS', keeper: 'Lily', greeting: 'Wild alpine blooms picked this morning!', gender: 'female', x: 30, z: 196, facingSouth: true, awningColor: 0xb84a70, wallColor: 0xf5ebf0, shirtColor: 0xc75c82 },
  { name: 'TECH HUB', keeper: 'Dev', greeting: 'Radios, GPS units, and LED headlamps!', gender: 'male', x: 43, z: 196, facingSouth: true, awningColor: 0x2f5f8f, wallColor: 0xe5ecf2, shirtColor: 0x3870a6 },
  { name: 'SPORTS', keeper: 'Coach Omar', greeting: 'Head to West Stadium for a 2v2 match!', gender: 'male', x: 56, z: 196, facingSouth: true, awningColor: 0x2f7548, wallColor: 0xeaf2eb, shirtColor: 0x3b8f58 },

  // South row flanking Valley Mall (7 shops facing North toward Mall promenade)
  { name: 'HARDWARE', keeper: 'Hank', greeting: 'Tow ropes, wrenches, and snow chains!', gender: 'male', x: -70, z: 240, facingSouth: false, awningColor: 0x705136, wallColor: 0xe3dcd1, shirtColor: 0x85603f },
  { name: 'BIKE SHOP', keeper: 'Tessa', greeting: 'Keep your scooter tuned for the bridges!', gender: 'female', x: -57, z: 240, facingSouth: false, awningColor: 0xb83e32, wallColor: 0xf0e9e4, shirtColor: 0xcc4739 },
  { name: 'CLOTHING', keeper: 'Sofia', greeting: 'Warm jackets for snowy mountain passes!', gender: 'female', x: -44, z: 240, facingSouth: false, awningColor: 0x624b82, wallColor: 0xefeaf5, shirtColor: 0x785d9e },
  { name: 'ICE CREAM', keeper: 'Leo Jr.', greeting: 'Vanilla, berry, and mountain mint cones!', gender: 'male', x: -31, z: 240, facingSouth: false, awningColor: 0x3596a8, wallColor: 0xeaf5f7, shirtColor: 0x42adbf },
  { name: 'JEWELRY', keeper: 'Priya', greeting: 'Handcrafted silver pendants from the ridge!', gender: 'female', x: 31, z: 240, facingSouth: false, awningColor: 0x8f7426, wallColor: 0xf5f0e1, shirtColor: 0xa88a2f },
  { name: 'PET SHOP', keeper: 'Benji', greeting: 'Treats for dogs, cats, and farm sheep!', gender: 'male', x: 44, z: 240, facingSouth: false, awningColor: 0x5d823b, wallColor: 0xeff3e8, shirtColor: 0x6d9946 },
  { name: 'MUSIC', keeper: 'Zoe', greeting: 'Guitars, vinyls, and bright horn chimes!', gender: 'female', x: 57, z: 240, facingSouth: false, awningColor: 0x9c3f59, wallColor: 0xf2e8ec, shirtColor: 0xb54b68 },
];

interface ShopkeeperEntry {
  readonly spec: ShopSpec;
  readonly rig: HumanoidRig;
  readonly pos: Vec3;
  readonly baseYaw: number;
  waveTimer: number;
}

export interface MallAndShopsHandles {
  readonly animate: (timeSeconds: number, playerPos: Vec3) => void;
  readonly setNightIntensity: (factor: number) => void;
  readonly isNearMallEntry: (pos: Vec3) => boolean;
  readonly getNearestShopNpc: (pos: Vec3) => { name: string; shop: string; greeting: string } | null;
  readonly triggerShopkeeperWave: (pos: Vec3) => { name: string; shop: string; greeting: string } | null;
  readonly getShopCount: () => number;
  readonly getShopkeeperCount: () => number;
  readonly getTotalBuildingCount: () => number;
}

export function buildMallAndShops(
  scene: THREE.Scene,
  physics: PhysicsContext,
): MallAndShopsHandles {
  const glowWindowMats: THREE.MeshStandardMaterial[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];
  const plazaLights: THREE.PointLight[] = [];

  // Paved shopping promenade connecting south road (z = 214) to all 15 shops and Valley Mall
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x767b82, roughness: 0.9 });
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(162, 0.04, 42), plazaMat);
  plaza.position.set(0, 0.02, 218);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const walkwayMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a8, roughness: 0.88 });
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(154, 0.055, 8), walkwayMat);
  walkway.position.set(0, 0.028, 218);
  walkway.receiveShadow = true;
  scene.add(walkway);

  // Build Grand VALLEY MALL at (0, 0, 244)
  buildGrandMall(scene, physics, glowWindowMats, lanternMats, plazaLights);

  // Entry ring kiosk marker in front of Valley Mall entrance
  const entryRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.2, 36),
    new THREE.MeshBasicMaterial({ color: 0x24b4a8, side: THREE.DoubleSide }),
  );
  entryRing.rotation.x = -Math.PI / 2;
  entryRing.position.set(MALL_ENTRY_POS.x, 0.08, MALL_ENTRY_POS.z);
  scene.add(entryRing);

  // Build 15 distinct shops + 15 animated shopkeepers
  const keepers: ShopkeeperEntry[] = [];
  for (let i = 0; i < SHOP_SPECS.length; i += 1) {
    const spec = SHOP_SPECS[i];
    if (spec === undefined) continue;
    const keeper = buildShopAndKeeper(scene, physics, spec, i, glowWindowMats, lanternMats);
    keepers.push(keeper);
  }

  function setNightIntensity(factor: number): void {
    const winIntensity = 0.2 + factor * 1.55;
    for (const mat of glowWindowMats) {
      mat.emissive.setHex(factor > 0.2 ? 0xffd785 : 0x5c461f);
      mat.emissiveIntensity = winIntensity;
    }
    for (const mat of lanternMats) {
      mat.emissiveIntensity = 0.4 + factor * 2.1;
    }
    for (const pt of plazaLights) {
      pt.intensity = factor * 26;
    }
  }

  function animate(timeSeconds: number, playerPos: Vec3): void {
    const pulse = 1 + Math.sin(timeSeconds * 3.5) * 0.06;
    entryRing.scale.set(pulse, 1, pulse);

    for (let i = 0; i < keepers.length; i += 1) {
      const k = keepers[i];
      if (k === undefined) continue;
      const dx = playerPos.x - k.pos.x;
      const dz = playerPos.z - k.pos.z;
      const dist = Math.hypot(dx, dz);

      animateHumanoidWalk(k.rig, timeSeconds * 0.6 + i, 0);
      if (k.waveTimer > 0) {
        k.waveTimer -= 0.016;
        k.rig.rightArm.rotation.set(-2.45 + Math.sin(timeSeconds * 10) * 0.28, 0, -0.35);
      }
      if (dist < 10) {
        k.rig.group.rotation.y = Math.atan2(dx, dz);
      } else {
        k.rig.group.rotation.y = k.baseYaw + Math.sin(timeSeconds * 0.7 + i) * 0.14;
      }
    }
  }

  function isNearMallEntry(pos: Vec3): boolean {
    return Math.hypot(pos.x - MALL_ENTRY_POS.x, pos.z - MALL_ENTRY_POS.z) <= MALL_ENTRY_RADIUS;
  }

  function findClosestKeeper(pos: Vec3, maxDist: number): ShopkeeperEntry | null {
    let best: ShopkeeperEntry | null = null;
    let bestDist = maxDist;
    for (const k of keepers) {
      const d = Math.hypot(pos.x - k.pos.x, pos.z - k.pos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = k;
      }
    }
    return best;
  }

  function getNearestShopNpc(pos: Vec3): { name: string; shop: string; greeting: string } | null {
    const k = findClosestKeeper(pos, 5.2);
    if (k === null) return null;
    return { name: k.spec.keeper, shop: k.spec.name, greeting: k.spec.greeting };
  }

  function triggerShopkeeperWave(pos: Vec3): { name: string; shop: string; greeting: string } | null {
    const k = findClosestKeeper(pos, 5.5);
    if (k === null) return null;
    k.waveTimer = 2.6;
    return { name: k.spec.keeper, shop: k.spec.name, greeting: k.spec.greeting };
  }

  return {
    animate,
    setNightIntensity,
    isNearMallEntry,
    getNearestShopNpc,
    triggerShopkeeperWave,
    getShopCount: () => SHOP_SPECS.length,
    getShopkeeperCount: () => keepers.length,
    getTotalBuildingCount: () => SHOP_SPECS.length + 1, // 15 shops + Valley Mall
  };
}

function buildGrandMall(
  scene: THREE.Scene,
  physics: PhysicsContext,
  glowWindowMats: THREE.MeshStandardMaterial[],
  lanternMats: THREE.MeshStandardMaterial[],
  plazaLights: THREE.PointLight[],
): void {
  const mx = 0;
  const mz = 244;
  const width = 44;
  const height = 11.2;
  const depth = 18;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.72 }),
  );
  body.position.set(mx, height / 2, mz);
  body.castShadow = true;
  body.receiveShadow = true;
  scene.add(body);
  addFixedBoxCollider(physics, { x: width, y: height, z: depth }, { x: mx, y: height / 2, z: mz }, { x: 0, y: 0, z: 0, w: 1 });

  // Modern teal-slate upper fascia
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.2, 1.8, depth + 1.2),
    new THREE.MeshStandardMaterial({ color: 0x1e5c63, roughness: 0.5 }),
  );
  fascia.position.set(mx, height + 0.5, mz);
  scene.add(fascia);

  // Glowing glass curtain facade windows facing north promenade (-Z)
  const mallGlassMat = new THREE.MeshStandardMaterial({
    color: 0xb7e4f0,
    emissive: 0x5c461f,
    emissiveIntensity: 0.25,
    roughness: 0.18,
  });
  glowWindowMats.push(mallGlassMat);
  for (const floorY of [3.2, 7.6]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(34, 2.8, 0.22), mallGlassMat);
    win.position.set(mx, floorY, mz - depth / 2 - 0.05);
    scene.add(win);
  }

  // Skylight dome on roof
  const skylight = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 11.5, 2.6, 12),
    mallGlassMat,
  );
  skylight.position.set(mx, height + 2.4, mz);
  scene.add(skylight);

  // Grand entrance canopy & doors
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.55, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xc25532, roughness: 0.58 }),
  );
  canopy.position.set(mx, 4.4, mz - depth / 2 - 2.6);
  scene.add(canopy);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 3.6, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x263845, roughness: 0.35 }),
  );
  door.position.set(mx, 1.8, mz - depth / 2 - 0.1);
  scene.add(door);

  const sign = createMallSign('VALLEY MALL  ·  SHOP (E)', '#184b52', '#f7f2e8', 15, 2.3);
  sign.position.set(mx, height + 0.5, mz - depth / 2 - 0.72);
  sign.rotation.y = Math.PI;
  scene.add(sign);

  // Warm entrance lantern globes + real PointLights for night ambiance
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffd578,
    emissiveIntensity: 0.45,
  });
  lanternMats.push(bulbMat);
  for (const lx of [-10, 10]) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 4.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.65 }),
    );
    pole.position.set(lx, 2.4, 229);
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bulbMat);
    bulb.position.set(lx, 5.0, 229);
    scene.add(bulb);
    const pt = new THREE.PointLight(0xffdca0, 0, 34, 1.4);
    pt.position.set(lx, 5.0, 228);
    scene.add(pt);
    plazaLights.push(pt);
  }
}

function buildShopAndKeeper(
  scene: THREE.Scene,
  physics: PhysicsContext,
  spec: ShopSpec,
  index: number,
  glowWindowMats: THREE.MeshStandardMaterial[],
  lanternMats: THREE.MeshStandardMaterial[],
): ShopkeeperEntry {
  const width = 10.2;
  const height = 4.6;
  const depth = 8.4;
  const dir = spec.facingSouth ? 1 : -1;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.84 }),
  );
  body.position.set(spec.x, height / 2, spec.z);
  body.receiveShadow = true;
  scene.add(body);
  addFixedBoxCollider(
    physics,
    { x: width, y: height, z: depth },
    { x: spec.x, y: height / 2, z: spec.z },
    { x: 0, y: 0, z: 0, w: 1 },
  );

  // Colored roof parapet & sloped awning
  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.6, 0.55, depth + 0.6),
    new THREE.MeshStandardMaterial({ color: spec.awningColor, roughness: 0.72 }),
  );
  parapet.position.set(spec.x, height + 0.25, spec.z);
  scene.add(parapet);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.8, 0.22, 2.2),
    new THREE.MeshStandardMaterial({ color: spec.awningColor, roughness: 0.68 }),
  );
  awning.position.set(spec.x, 3.05, spec.z + dir * (depth / 2 + 0.95));
  awning.rotation.x = dir * 0.24;
  scene.add(awning);

  // Door + glowing shop window
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.3, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.8 }),
  );
  door.position.set(spec.x - 2.3, 1.15, spec.z + dir * (depth / 2 + 0.05));
  scene.add(door);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xf7e6b5,
    emissive: 0x5c461f,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  glowWindowMats.push(winMat);
  const win = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.65, 0.14), winMat);
  win.position.set(spec.x + 1.5, 1.75, spec.z + dir * (depth / 2 + 0.05));
  scene.add(win);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c0,
    emissive: 0xffd273,
    emissiveIntensity: 0.45,
  });
  lanternMats.push(lampMat);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lampMat);
  bulb.position.set(spec.x, 2.75, spec.z + dir * (depth / 2 + 1.6));
  scene.add(bulb);

  const sign = createMallSign(spec.name, '#232c36', '#f7f2e8', 6.4, 1.05);
  sign.position.set(spec.x, height + 0.3, spec.z + dir * (depth / 2 + 0.36));
  sign.rotation.y = spec.facingSouth ? 0 : Math.PI;
  scene.add(sign);

  // Place animated humanoid shopkeeper standing right in front of the doorway
  const keeperPos: Vec3 = {
    x: spec.x + (index % 2 === 0 ? -0.4 : 0.4),
    y: 0,
    z: spec.z + dir * (depth / 2 + 2.15),
  };
  const baseYaw = spec.facingSouth ? 0 : Math.PI;
  const rig = buildHumanoidMesh(`shopkeeper-${spec.keeper.toLowerCase()}`, {
    gender: spec.gender,
    skinColor: index % 2 === 0 ? 0xe0b28e : 0xc6906a,
    hairColor: index % 3 === 0 ? 0x261d17 : 0x5c3e2a,
    topColor: spec.shirtColor,
    accentColor: 0xf4f0e8, // Crisp shop apron accent
    pantsColor: 0x2f3b4a,
    bootColor: 0x2b241f,
    hatColor: null,
    showCourierGear: false,
  });
  rig.group.position.set(keeperPos.x, 0, keeperPos.z);
  rig.group.rotation.y = baseYaw;
  scene.add(rig.group);

  return {
    spec,
    rig,
    pos: keeperPos,
    baseYaw,
    waveTimer: 0,
  };
}

function createMallSign(
  text: string,
  bgColor: string,
  fgColor: string,
  width: number,
  height: number,
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error(`Failed to create 2D canvas context for mall sign: ${text}`);
  }
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = fgColor;
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 42);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.16),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.58 }),
  );
}

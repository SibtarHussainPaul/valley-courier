import * as THREE from 'three';
import { addFixedBoxCollider, addFixedCylinderCollider, type PhysicsContext } from '../physics/physicsWorld';
import type { Vec3 } from '../types/state';

export interface BridgeSpec {
  readonly x: number;
  readonly z: number;
  readonly spanAlongX: boolean;
}

export const RIVER_OFFSET = 150;
export const RIVER_HALF_WIDTH = 5;
export const RIVER_HALF_LENGTH = 155;
export const BRIDGE_ARCH_SPAN = 16.4;
export const BRIDGE_ARCH_WIDTH = 10.6;
export const BRIDGE_ARCH_RISE = 1.95;

export const BRIDGE_SPECS: readonly BridgeSpec[] = [
  { x: 0, z: -150, spanAlongX: false },   // North Pine Ridge Bridge
  { x: 0, z: 150, spanAlongX: false },    // South Bridge (leads to Valley Mall & Shops)
  { x: -150, z: -50, spanAlongX: true },  // Schoolhouse Bridge
  { x: -150, z: 80, spanAlongX: true },   // Valley Farm Bridge
  { x: -150, z: 0, spanAlongX: true },    // Stadium Road Bridge
  { x: 150, z: -60, spanAlongX: true },   // Timber Mill Bridge
  { x: 150, z: 85, spanAlongX: true },    // SE Lookout Bridge
  { x: 150, z: 0, spanAlongX: true },     // Race Circuit Road Bridge
];

/**
 * Returns the exact height of the ground or semicircle bridge deck under (x, z),
 * plus the slope pitch along the bridge axis so vehicles tilt naturally climbing and descending!
 */
export function getBridgeSurfaceAt(x: number, z: number): { height: number; onBridge: boolean } {
  const halfSpan = BRIDGE_ARCH_SPAN / 2;
  const halfWidth = BRIDGE_ARCH_WIDTH / 2 - 0.15;

  for (const b of BRIDGE_SPECS) {
    const along = b.spanAlongX ? x - b.x : z - b.z;
    const across = b.spanAlongX ? z - b.z : x - b.x;
    if (Math.abs(along) <= halfSpan && Math.abs(across) <= halfWidth) {
      const t = along / halfSpan;
      const archY = Math.sqrt(Math.max(0, 1 - t * t)) * BRIDGE_ARCH_RISE + 0.14;
      return { height: archY, onBridge: true };
    }
  }
  return { height: 0, onBridge: false };
}

export function getSurfaceHeightAt(x: number, z: number): number {
  return getBridgeSurfaceAt(x, z).height;
}

export function getBridgePitchAt(x: number, z: number, headingYaw: number): number {
  const sampleDist = 1.6;
  const fx = Math.sin(headingYaw) * sampleDist;
  const fz = Math.cos(headingYaw) * sampleDist;
  const frontY = getSurfaceHeightAt(x + fx, z + fz);
  const backY = getSurfaceHeightAt(x - fx, z - fz);
  return Math.atan2(backY - frontY, sampleDist * 2);
}

export function isPointOverWater(pos: Vec3): boolean {
  if (getBridgeSurfaceAt(pos.x, pos.z).onBridge) {
    return false;
  }
  const inNS = Math.abs(pos.x) <= RIVER_HALF_LENGTH && Math.abs(Math.abs(pos.z) - RIVER_OFFSET) <= RIVER_HALF_WIDTH - 0.2;
  const inEW = Math.abs(pos.z) <= RIVER_HALF_LENGTH && Math.abs(Math.abs(pos.x) - RIVER_OFFSET) <= RIVER_HALF_WIDTH - 0.2;
  return inNS || inEW;
}

export interface WaterHandles {
  readonly animate: (timeSeconds: number) => void;
  readonly setNightIntensity: (factor: number) => void;
  readonly getBridgeCount: () => number;
  readonly getFountainCount: () => number;
}

/**
 * Adds solid invisible barrier walls along every riverbank section NOT covered by a bridge opening,
 * guaranteeing neither players nor vehicles can walk/drive across the water.
 */
function addRiverBankBarrierSegments(
  physics: PhysicsContext,
  riverCoord: number,
  vertical: boolean,
  bridgeCenters: readonly number[],
): void {
  const gapHalf = BRIDGE_ARCH_WIDTH / 2 - 0.5;
  const sorted = [...bridgeCenters].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];
  let cursor = -RIVER_HALF_LENGTH;
  for (const c of sorted) {
    const start = c - gapHalf;
    if (start > cursor + 0.5) {
      ranges.push([cursor, start]);
    }
    cursor = c + gapHalf;
  }
  if (cursor < RIVER_HALF_LENGTH - 0.5) {
    ranges.push([cursor, RIVER_HALF_LENGTH]);
  }

  // Place a solid tall invisible barrier centered along the water ribbon for each non-bridge segment
  for (const [rStart, rEnd] of ranges) {
    const len = rEnd - rStart;
    const mid = (rStart + rEnd) / 2;
    const sx = vertical ? RIVER_HALF_WIDTH * 2 : len;
    const sz = vertical ? len : RIVER_HALF_WIDTH * 2;
    const px = vertical ? riverCoord : mid;
    const pz = vertical ? mid : riverCoord;
    addFixedBoxCollider(
      physics,
      { x: sx, y: 6.0, z: sz },
      { x: px, y: 3.0, z: pz },
      { x: 0, y: 0, z: 0, w: 1 },
    );
  }
}

export function buildWaterFeatures(scene: THREE.Scene, physics: PhysicsContext): WaterHandles {
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2b8ec4,
    roughness: 0.16,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const bankMat = new THREE.MeshStandardMaterial({ color: 0xc8b996, roughness: 0.96 });
  const woodDeckMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.88 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbec5cb, roughness: 0.82 });
  const archStoneMat = new THREE.MeshStandardMaterial({ color: 0x8a9299, roughness: 0.88 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
  const dropletMat = new THREE.MeshBasicMaterial({ color: 0xc8f0ff });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe8a3,
    emissive: 0xffd268,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  // ==================== 4 SCENIC VALLEY RIVERS (moat at ±150 m) ====================
  const riverWidth = RIVER_HALF_WIDTH * 2;
  const riverLength = RIVER_HALF_LENGTH * 2;
  const rippleStrips: THREE.Mesh[] = [];
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xa8e0ff,
    transparent: true,
    opacity: 0.35,
  });

  const addRiver = (x: number, z: number, vertical: boolean): void => {
    const sx = vertical ? riverWidth : riverLength;
    const sz = vertical ? riverLength : riverWidth;

    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(sx + (vertical ? 3.2 : 0), 0.03, sz + (vertical ? 0 : 3.2)),
      bankMat,
    );
    bank.position.set(x, 0.015, z);
    bank.receiveShadow = true;
    scene.add(bank);

    const water = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.05, sz), waterMat);
    water.position.set(x, 0.03, z);
    water.receiveShadow = true;
    scene.add(water);

    for (let i = -120; i <= 120; i += 30) {
      const streak = new THREE.Mesh(
        new THREE.BoxGeometry(vertical ? 1.4 : 10, 0.01, vertical ? 10 : 1.4),
        rippleMat,
      );
      streak.position.set(
        vertical ? x + Math.sin(i) * 2.2 : x + i,
        0.062,
        vertical ? z + i : z + Math.cos(i) * 2.2,
      );
      streak.userData = { baseX: streak.position.x, baseZ: streak.position.z, vertical, phase: i * 0.1 };
      scene.add(streak);
      rippleStrips.push(streak);
    }
  };

  addRiver(0, -RIVER_OFFSET, false); // North River
  addRiver(0, RIVER_OFFSET, false);  // South River
  addRiver(-RIVER_OFFSET, 0, true);  // West River
  addRiver(RIVER_OFFSET, 0, true);   // East River

  // SOLID WATER BARRIERS everywhere EXCEPT the 8 bridge openings!
  addRiverBankBarrierSegments(physics, -RIVER_OFFSET, false, [0]);
  addRiverBankBarrierSegments(physics, RIVER_OFFSET, false, [0]);
  addRiverBankBarrierSegments(physics, -RIVER_OFFSET, true, [-50, 0, 80]);
  addRiverBankBarrierSegments(physics, RIVER_OFFSET, true, [-60, 0, 85]);

  // ==================== 8 SEMICIRCLE ARCHED BRIDGES ====================
  const segments = 12;

  for (const b of BRIDGE_SPECS) {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(b.x, 0, b.z);
    if (!b.spanAlongX) {
      bridgeGroup.rotation.y = Math.PI / 2;
    }

    for (let i = 0; i < segments; i += 1) {
      const t0 = -1 + (2 * i) / segments;
      const t1 = -1 + (2 * (i + 1)) / segments;
      const x0 = t0 * (BRIDGE_ARCH_SPAN / 2);
      const x1 = t1 * (BRIDGE_ARCH_SPAN / 2);
      const y0 = Math.sqrt(Math.max(0, 1 - t0 * t0)) * BRIDGE_ARCH_RISE;
      const y1 = Math.sqrt(Math.max(0, 1 - t1 * t1)) * BRIDGE_ARCH_RISE;

      const midX = (x0 + x1) / 2;
      const midY = (y0 + y1) / 2;
      const segLen = Math.hypot(x1 - x0, y1 - y0) + 0.16;
      const slope = Math.atan2(y1 - y0, x1 - x0);

      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 0.28, BRIDGE_ARCH_WIDTH),
        woodDeckMat,
      );
      plank.position.set(midX, midY + 0.04, 0);
      plank.rotation.z = slope;
      plank.receiveShadow = true;
      plank.castShadow = true;
      bridgeGroup.add(plank);

      for (const side of [-1, 1]) {
        const rz = side * (BRIDGE_ARCH_WIDTH / 2 - 0.25);
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.2, 0.32), railMat);
        topRail.position.set(midX, midY + 1.06, rz);
        topRail.rotation.z = slope;
        topRail.castShadow = true;
        bridgeGroup.add(topRail);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.08, 0.32), stoneMat);
        post.position.set(x0, y0 + 0.56, rz);
        bridgeGroup.add(post);
      }
    }

    for (const side of [-1, 1]) {
      const az = side * (BRIDGE_ARCH_WIDTH / 2 - 0.18);
      const archRing = new THREE.Mesh(
        new THREE.TorusGeometry(BRIDGE_ARCH_SPAN / 2 - 1.1, 0.36, 10, 28, Math.PI),
        archStoneMat,
      );
      archRing.position.set(0, 0.0, az);
      archRing.scale.set(1, BRIDGE_ARCH_RISE / (BRIDGE_ARCH_SPAN / 2 - 1.1) + 0.08, 1);
      bridgeGroup.add(archRing);

      for (const end of [-1, 1]) {
        const px = end * (BRIDGE_ARCH_SPAN / 2 + 0.15);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.95), stoneMat);
        pillar.position.set(px, 1.1, az);
        pillar.castShadow = true;
        bridgeGroup.add(pillar);

        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), lanternMat);
        lantern.position.set(px, 2.42, az);
        bridgeGroup.add(lantern);
      }
    }

    scene.add(bridgeGroup);

    // Side guardrail physics colliders keep vehicles safely on the bridge deck
    for (const side of [-1, 1]) {
      const rx = b.spanAlongX ? b.x : b.x + side * (BRIDGE_ARCH_WIDTH / 2 - 0.25);
      const rz = b.spanAlongX ? b.z + side * (BRIDGE_ARCH_WIDTH / 2 - 0.25) : b.z;
      const rsx = b.spanAlongX ? BRIDGE_ARCH_SPAN : 0.48;
      const rsz = b.spanAlongX ? 0.48 : BRIDGE_ARCH_SPAN;
      addFixedBoxCollider(
        physics,
        { x: rsx, y: 4.5, z: rsz },
        { x: rx, y: 2.25, z: rz },
        { x: 0, y: 0, z: 0, w: 1 },
      );
    }
  }

  // ==================== 3 ANIMATED TOWN WATER FOUNTAINS ====================
  const fountainSpots: readonly (readonly [number, number])[] = [
    [34, -34],  // Clinic Plaza
    [-34, -34], // Food Shop Courtyard
    [-34, 34],  // Home Garden
  ];

  interface Droplet {
    readonly mesh: THREE.Mesh;
    readonly baseX: number;
    readonly baseZ: number;
    readonly angle: number;
    readonly phase: number;
  }
  const droplets: Droplet[] = [];

  for (const [fx, fz] of fountainSpots) {
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.85, 20), stoneMat);
    basinOuter.position.set(fx, 0.425, fz);
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    scene.add(basinOuter);

    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, 0.14, 20), waterMat);
    pool.position.set(fx, 0.82, fz);
    scene.add(pool);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.72, 1.75, 14), stoneMat);
    pillar.position.set(fx, 1.45, fz);
    pillar.castShadow = true;
    scene.add(pillar);

    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.72, 0.42, 16), stoneMat);
    topBowl.position.set(fx, 2.28, fz);
    topBowl.castShadow = true;
    scene.add(topBowl);

    const topWater = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.08, 16), waterMat);
    topWater.position.set(fx, 2.48, fz);
    scene.add(topWater);

    const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.1, 10), dropletMat);
    plume.position.set(fx, 2.95, fz);
    scene.add(plume);

    for (let j = 0; j < 10; j += 1) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), dropletMat);
      const angle = (j / 10) * Math.PI * 2;
      drop.position.set(fx, 2.5, fz);
      scene.add(drop);
      droplets.push({ mesh: drop, baseX: fx, baseZ: fz, angle, phase: j * 0.37 });
    }

    addFixedCylinderCollider(physics, 3.55, 2.2, { x: fx, y: 1.1, z: fz });
  }

  function animate(timeSeconds: number): void {
    for (const s of rippleStrips) {
      const data = s.userData as { baseX: number; baseZ: number; vertical: boolean; phase: number };
      const drift = Math.sin(timeSeconds * 1.4 + data.phase) * 3.8;
      if (data.vertical) {
        s.position.z = data.baseZ + drift;
      } else {
        s.position.x = data.baseX + drift;
      }
    }

    for (const d of droplets) {
      const cycle = (timeSeconds * 1.35 + d.phase) % 1;
      const r = cycle * 2.15;
      const y = 2.6 + Math.sin(cycle * Math.PI) * 1.3 - cycle * 1.65;
      d.mesh.position.set(
        d.baseX + Math.cos(d.angle) * r,
        y,
        d.baseZ + Math.sin(d.angle) * r,
      );
    }
  }

  function setNightIntensity(factor: number): void {
    lanternMat.emissiveIntensity = 0.4 + factor * 1.5;
  }

  return {
    animate,
    setNightIntensity,
    getBridgeCount: () => BRIDGE_SPECS.length,
    getFountainCount: () => fountainSpots.length,
  };
}

import * as THREE from 'three';
import type { CharacterGender, Vec3 } from '../types/state';
import { buildHumanoidMesh, type HumanoidRig } from './characterMesh';
import { POINTS } from './valleyLayout';

export interface NpcSpec {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly position: Vec3;
  readonly facingYaw: number;
  readonly gender: CharacterGender;
  readonly skinColor: number;
  readonly hairColor: number;
  readonly topColor: number;
  readonly accentColor: number;
  readonly pantsColor: number;
  readonly hatColor: number | null;
}

const NPC_ROSTER: readonly NpcSpec[] = [
  {
    id: 'shopkeeper',
    name: 'Sam',
    role: 'Shopkeeper',
    position: { x: -20.5, y: 0, z: -18.8 },
    facingYaw: 0.4,
    gender: 'male',
    skinColor: 0xe3b896,
    hairColor: 0x3b2a1e,
    topColor: 0x3c7d52,
    accentColor: 0xf4eee0,
    pantsColor: 0x36414b,
    hatColor: null,
  },
  {
    id: 'doctor',
    name: 'Dr. Maya',
    role: 'Clinic Doctor',
    position: { x: 24.5, y: 0, z: -19.5 },
    facingYaw: -0.4,
    gender: 'female',
    skinColor: 0xd9a982,
    hairColor: 0x1e1815,
    topColor: 0xf2f6f8,
    accentColor: 0x35688f,
    pantsColor: 0x4b7496,
    hatColor: 0x35688f,
  },
  {
    id: 'attendant',
    name: 'Leo',
    role: 'Fuel Attendant',
    position: { x: 22.8, y: 0, z: 18 },
    facingYaw: -Math.PI / 2,
    gender: 'male',
    skinColor: 0xe6bf9f,
    hairColor: 0x573b26,
    topColor: 0x1f6e6e,
    accentColor: 0xe8a838,
    pantsColor: 0x2c3e48,
    hatColor: 0x1f6e6e,
  },
  {
    id: 'neighbor',
    name: 'Priya',
    role: 'Neighbor',
    position: { x: -18.8, y: 0, z: 24.8 },
    facingYaw: Math.PI / 2,
    gender: 'female',
    skinColor: 0xc99670,
    hairColor: 0x1a1513,
    topColor: 0xa84c63,
    accentColor: 0xf2d9b8,
    pantsColor: 0x323f4e,
    hatColor: null,
  },
  {
    id: 'villager-north',
    name: 'Tom',
    role: 'Pine Ridge Elder',
    position: { x: POINTS.northGate.x + 5.5, y: 0, z: POINTS.northGate.z - 8 },
    facingYaw: 0,
    gender: 'male',
    skinColor: 0xe4bca0,
    hairColor: 0x8f8c88,
    topColor: 0x6e553e,
    accentColor: 0xc99f62,
    pantsColor: 0x383e45,
    hatColor: 0x594534,
  },
  {
    id: 'teacher',
    name: 'Clara',
    role: 'Teacher',
    position: { x: POINTS.westSchoolStop.x - 8, y: 0, z: POINTS.westSchoolStop.z + 5 },
    facingYaw: Math.PI / 2,
    gender: 'female',
    skinColor: 0xe8c4a8,
    hairColor: 0x6e3d24,
    topColor: 0x9c493b,
    accentColor: 0xede6d8,
    pantsColor: 0x3a404a,
    hatColor: null,
  },
  {
    id: 'farmer',
    name: 'Joe',
    role: 'Farmer',
    position: { x: POINTS.swFarmStop.x - 8, y: 0, z: POINTS.swFarmStop.z - 4 },
    facingYaw: Math.PI / 2,
    gender: 'male',
    skinColor: 0xdcb08e,
    hairColor: 0x4b3828,
    topColor: 0x466d8c,
    accentColor: 0xd4a448,
    pantsColor: 0x33475c,
    hatColor: 0xc79a44,
  },
  {
    id: 'foreman',
    name: 'Raj',
    role: 'Mill Foreman',
    position: { x: POINTS.eastMillStop.x + 8, y: 0, z: POINTS.eastMillStop.z + 4 },
    facingYaw: -Math.PI / 2,
    gender: 'male',
    skinColor: 0xc28f68,
    hairColor: 0x1a1614,
    topColor: 0xd9872b,
    accentColor: 0x33383d,
    pantsColor: 0x3a4046,
    hatColor: 0xe6b830,
  },
  {
    id: 'ranger',
    name: 'Elena',
    role: 'Lookout Ranger',
    position: { x: POINTS.seLookoutStop.x + 8, y: 0, z: POINTS.seLookoutStop.z - 4 },
    facingYaw: -Math.PI / 2,
    gender: 'female',
    skinColor: 0xe3ba9a,
    hairColor: 0x322217,
    topColor: 0x3b6950,
    accentColor: 0xd9b364,
    pantsColor: 0x3d3832,
    hatColor: 0x2d503d,
  },
  {
    id: 'guard',
    name: 'Arun',
    role: 'Bridge Guard',
    position: { x: POINTS.southBridgeRoad.x - 5.5, y: 0, z: POINTS.southBridgeRoad.z + 8 },
    facingYaw: Math.PI,
    gender: 'male',
    skinColor: 0xc8956e,
    hairColor: 0x1b1714,
    topColor: 0x35506b,
    accentColor: 0xe6c34e,
    pantsColor: 0x242c36,
    hatColor: 0x263b52,
  },
];

interface NpcInstance {
  readonly spec: NpcSpec;
  readonly rig: HumanoidRig;
  waveTimer: number;
}

export interface NpcSystem {
  readonly update: (playerPos: Vec3, timeSeconds: number, dt: number) => void;
  readonly triggerWaveNear: (pos: Vec3, maxDist?: number) => NpcSpec | null;
  readonly getCount: () => number;
}

export function createNpcSystem(scene: THREE.Scene): NpcSystem {
  const npcs: NpcInstance[] = [];

  for (const spec of NPC_ROSTER) {
    const rig = buildHumanoidMesh(`npc-${spec.id}`, {
      gender: spec.gender,
      skinColor: spec.skinColor,
      hairColor: spec.hairColor,
      topColor: spec.topColor,
      accentColor: spec.accentColor,
      pantsColor: spec.pantsColor,
      bootColor: 0x2d241e,
      hatColor: spec.hatColor,
      showCourierGear: false,
    });
    rig.group.position.set(spec.position.x, spec.position.y, spec.position.z);
    rig.group.rotation.y = spec.facingYaw;
    scene.add(rig.group);
    npcs.push({ spec, rig, waveTimer: 0 });
  }

  function update(playerPos: Vec3, timeSeconds: number, dt: number): void {
    for (let i = 0; i < npcs.length; i += 1) {
      const npc = npcs[i];
      if (npc === undefined) {
        continue;
      }
      const dx = playerPos.x - npc.spec.position.x;
      const dz = playerPos.z - npc.spec.position.z;
      const dist = Math.hypot(dx, dz);

      const targetYaw = dist < 14 ? Math.atan2(dx, dz) : npc.spec.facingYaw;
      npc.rig.group.rotation.y = lerpAngle(npc.rig.group.rotation.y, targetYaw, Math.min(1, dt * 6));

      // Gentle idle breathing bob
      npc.rig.group.position.y = Math.sin(timeSeconds * 2.1 + i * 1.1) * 0.02;

      if (npc.waveTimer > 0) {
        npc.waveTimer = Math.max(0, npc.waveTimer - dt);
        npc.rig.rightArm.rotation.x = -2.45;
        npc.rig.rightArm.rotation.z = -0.35 + Math.sin(timeSeconds * 16) * 0.3;
      } else {
        npc.rig.rightArm.rotation.x = THREE.MathUtils.lerp(npc.rig.rightArm.rotation.x, 0, Math.min(1, dt * 8));
        npc.rig.rightArm.rotation.z = THREE.MathUtils.lerp(npc.rig.rightArm.rotation.z, 0, Math.min(1, dt * 8));
      }
    }
  }

  function triggerWaveNear(pos: Vec3, maxDist = 14): NpcSpec | null {
    let closest: NpcInstance | null = null;
    let bestDist = maxDist;
    for (const npc of npcs) {
      const d = Math.hypot(pos.x - npc.spec.position.x, pos.z - npc.spec.position.z);
      if (d < bestDist) {
        bestDist = d;
        closest = npc;
      }
    }
    if (closest !== null) {
      closest.waveTimer = 2.6;
      return closest.spec;
    }
    return null;
  }

  return {
    update,
    triggerWaveNear,
    getCount: () => npcs.length,
  };
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  return current + diff * alpha;
}

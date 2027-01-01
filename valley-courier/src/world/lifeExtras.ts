import * as THREE from 'three';
import { animateHumanoidWalk, buildHumanoidMesh, type HumanoidRig } from './characterMesh';
import { LANDMARKS } from './valleyLayout';

interface RoamingActor {
  readonly group: THREE.Group;
  readonly rig?: HumanoidRig;
  readonly centerX: number;
  readonly centerZ: number;
  readonly radius: number;
  readonly speed: number;
  readonly phase: number;
  readonly bobAmp: number;
}

export interface LifeExtrasHandles {
  readonly animate: (timeSeconds: number) => void;
  readonly getStudentCount: () => number;
  readonly getAnimalCount: () => number;
}

export function createLifeExtras(scene: THREE.Scene): LifeExtrasHandles {
  const students: RoamingActor[] = [];
  const animals: RoamingActor[] = [];

  // ==================== 6 SCHOOL NPC STUDENTS (at Schoolhouse) ====================
  const schoolX = LANDMARKS.westSchool.x;
  const schoolZ = LANDMARKS.westSchool.z;
  const studentColors = [
    { top: 0x3b6fa0, pants: 0x2b3440, gender: 'male' as const },
    { top: 0xb84c5e, pants: 0x363b47, gender: 'female' as const },
    { top: 0xd99b26, pants: 0x2b3440, gender: 'male' as const },
    { top: 0x3d8b65, pants: 0x363b47, gender: 'female' as const },
    { top: 0x6f55a6, pants: 0x2f3542, gender: 'female' as const },
    { top: 0x356991, pants: 0x2b3440, gender: 'male' as const },
  ];

  for (let i = 0; i < studentColors.length; i += 1) {
    const spec = studentColors[i];
    if (spec === undefined) continue;
    const rig = buildHumanoidMesh(`school-student-${i}`, {
      gender: spec.gender,
      skinColor: i % 2 === 0 ? 0xe5be9d : 0xc99670,
      hairColor: i % 3 === 0 ? 0x5c3c24 : 0x221914,
      topColor: spec.top,
      accentColor: 0xf4eee0,
      pantsColor: spec.pants,
      bootColor: 0x2b2420,
      hatColor: null,
      showCourierGear: false,
    });
    // Slightly smaller student scale
    rig.group.scale.setScalar(0.78);
    // Cute school backpack
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.34, 0.16),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xc94d3a : 0x2b7a78, roughness: 0.78 }),
    );
    pack.position.set(0, 1.05, -0.2);
    rig.group.add(pack);

    const cx = schoolX + 9.5 + (i % 2) * 3.8;
    const cz = schoolZ - 7.5 + Math.floor(i / 2) * 7.2;
    rig.group.position.set(cx, 0, cz);
    scene.add(rig.group);
    students.push({
      group: rig.group,
      rig,
      centerX: cx,
      centerZ: cz,
      radius: 1.8 + (i % 2) * 0.8,
      speed: 1.0 + (i % 3) * 0.28,
      phase: i * 1.15,
      bobAmp: 0.03,
    });
  }

  // ==================== 8 FARM ANIMALS (inside Valley Farm pasture) ====================
  const farmX = LANDMARKS.swFarm.x;
  const farmZ = LANDMARKS.swFarm.z;
  const pastureCenterX = farmX - 18;
  const pastureCenterZ = farmZ;

  // 2 Spotted Cows
  for (let i = 0; i < 2; i += 1) {
    const cow = buildCowMesh();
    const cx = pastureCenterX - 3 + i * 6;
    const cz = pastureCenterZ - 5 + i * 2;
    cow.position.set(cx, 0, cz);
    scene.add(cow);
    animals.push({ group: cow, centerX: cx, centerZ: cz, radius: 2.2, speed: 0.55, phase: i * 2.1, bobAmp: 0.03 });
  }

  // 2 Fluffy Sheep
  for (let i = 0; i < 2; i += 1) {
    const sheep = buildSheepMesh();
    const cx = pastureCenterX + 4 - i * 8;
    const cz = pastureCenterZ + 4 + i * 2;
    sheep.position.set(cx, 0, cz);
    scene.add(sheep);
    animals.push({ group: sheep, centerX: cx, centerZ: cz, radius: 2.0, speed: 0.72, phase: i * 1.7 + 0.8, bobAmp: 0.05 });
  }

  // 2 Pink Pigs
  for (let i = 0; i < 2; i += 1) {
    const pig = buildPigMesh();
    const cx = pastureCenterX - 2 + i * 4.5;
    const cz = pastureCenterZ + 1;
    pig.position.set(cx, 0, cz);
    scene.add(pig);
    animals.push({ group: pig, centerX: cx, centerZ: cz, radius: 1.6, speed: 0.85, phase: i * 2.9, bobAmp: 0.04 });
  }

  // 2 Pecking Chickens
  for (let i = 0; i < 2; i += 1) {
    const chicken = buildChickenMesh();
    const cx = farmX + 7.5 + i * 2.5;
    const cz = farmZ - 7 + i * 2;
    chicken.position.set(cx, 0, cz);
    scene.add(chicken);
    animals.push({ group: chicken, centerX: cx, centerZ: cz, radius: 1.2, speed: 1.4, phase: i * 1.5, bobAmp: 0.07 });
  }

  function animate(timeSeconds: number): void {
    for (const s of students) {
      const a = timeSeconds * s.speed + s.phase;
      const nx = s.centerX + Math.cos(a) * s.radius;
      const nz = s.centerZ + Math.sin(a) * s.radius;
      s.group.position.set(nx, Math.abs(Math.sin(a * 3)) * s.bobAmp, nz);
      s.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      if (s.rig !== undefined) {
        animateHumanoidWalk(s.rig, a * 4.5, 0.75);
      }
    }

    for (const an of animals) {
      const a = timeSeconds * an.speed + an.phase;
      const nx = an.centerX + Math.cos(a) * an.radius;
      const nz = an.centerZ + Math.sin(a * 0.8) * an.radius;
      an.group.position.set(nx, Math.abs(Math.sin(a * 4)) * an.bobAmp, nz);
      an.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a * 0.8) * 0.8);
    }
  }

  return {
    animate,
    getStudentCount: () => students.length,
    getAnimalCount: () => animals.length,
  };
}

function buildCowMesh(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.85 });
  const spot = new THREE.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.9 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xe6a8a8, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 1.65), white);
  body.position.y = 0.88;
  body.castShadow = true;
  g.add(body);

  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.4, 0.55), spot);
  patch.position.set(0, 0.96, 0.15);
  g.add(patch);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.52), white);
  head.position.set(0, 1.15, 0.98);
  g.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.14), pink);
  snout.position.set(0, 1.05, 1.26);
  g.add(snout);

  for (const [lx, lz] of [[-0.32, 0.55], [0.32, 0.55], [-0.32, -0.55], [0.32, -0.55]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), white);
    leg.position.set(lx, 0.28, lz);
    g.add(leg);
  }
  return g;
}

function buildSheepMesh(): THREE.Group {
  const g = new THREE.Group();
  const wool = new THREE.MeshStandardMaterial({ color: 0xf0ede4, roughness: 0.98 });
  const face = new THREE.MeshStandardMaterial({ color: 0x3e3a36, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 1.12), wool);
  body.position.y = 0.66;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.42), face);
  head.position.set(0, 0.8, 0.65);
  g.add(head);

  for (const [lx, lz] of [[-0.24, 0.35], [0.24, 0.35], [-0.24, -0.35], [0.24, -0.35]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), face);
    leg.position.set(lx, 0.21, lz);
    g.add(leg);
  }
  return g;
}

function buildPigMesh(): THREE.Group {
  const g = new THREE.Group();
  const pink = new THREE.MeshStandardMaterial({ color: 0xe6a1a8, roughness: 0.82 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: 0xd47e88, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 1.02), pink);
  body.position.y = 0.52;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.38), pink);
  head.position.set(0, 0.62, 0.62);
  g.add(head);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 10), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.56, 0.84);
  g.add(snout);

  for (const [lx, lz] of [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.32], [0.2, -0.32]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), pink);
    leg.position.set(lx, 0.15, lz);
    g.add(leg);
  }
  return g;
}

function buildChickenMesh(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf7f5ee, roughness: 0.85 });
  const comb = new THREE.MeshStandardMaterial({ color: 0xd93832, roughness: 0.7 });
  const beak = new THREE.MeshStandardMaterial({ color: 0xe6a62e, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.44), white);
  body.position.y = 0.28;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), white);
  head.position.set(0, 0.48, 0.2);
  g.add(head);

  const redTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.14), comb);
  redTop.position.set(0, 0.62, 0.2);
  g.add(redTop);

  const bill = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), beak);
  bill.rotation.x = Math.PI / 2;
  bill.position.set(0, 0.46, 0.34);
  g.add(bill);

  return g;
}

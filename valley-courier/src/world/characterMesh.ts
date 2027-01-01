import * as THREE from 'three';
import type { CharacterGender } from '../types/state';

export interface HumanoidAppearance {
  readonly gender: CharacterGender;
  readonly skinColor: number;
  readonly hairColor: number;
  readonly topColor: number;
  readonly accentColor: number;
  readonly pantsColor: number;
  readonly bootColor: number;
  readonly hatColor: number | null;
  readonly showCourierGear: boolean;
}

export interface HumanoidRig {
  readonly group: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly leftLeg: THREE.Group;
  readonly rightLeg: THREE.Group;
  readonly deliveryBag: THREE.Group | null;
}

export function buildHumanoidMesh(name: string, look: HumanoidAppearance): HumanoidRig {
  const group = new THREE.Group();
  group.name = name;

  const skinMat = new THREE.MeshStandardMaterial({ color: look.skinColor, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: look.hairColor, roughness: 0.85 });
  const topMat = new THREE.MeshStandardMaterial({ color: look.topColor, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: look.accentColor, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: look.pantsColor, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: look.bootColor, roughness: 0.9 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.25 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x9c5548, roughness: 0.6 });

  const isFemale = look.gender === 'female';

  // Articulated legs with boots (pivoted at hip y = 0.74)
  const buildLeg = (offsetX: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(offsetX, 0.74, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.088 : 0.098, isFemale ? 0.074 : 0.084, 0.56, 10),
      pantsMat,
    );
    thigh.position.y = -0.28;
    thigh.castShadow = true;
    pivot.add(thigh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.28), bootMat);
    boot.position.set(0, -0.64, 0.05);
    boot.castShadow = true;
    pivot.add(boot);

    return pivot;
  };

  const leftLeg = buildLeg(-0.13);
  const rightLeg = buildLeg(0.13);
  group.add(leftLeg, rightLeg);

  // Torso (waist + chest)
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.42 : 0.48, 0.56, isFemale ? 0.24 : 0.27),
    topMat,
  );
  torso.position.y = 1.03;
  torso.castShadow = true;
  group.add(torso);

  // Subtle belt / skirt or hem trim
  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.45 : 0.5, 0.08, isFemale ? 0.26 : 0.29),
    accentMat,
  );
  belt.position.y = 0.78;
  group.add(belt);

  // Scarf / collar accent
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.19, 0.11, 12),
    accentMat,
  );
  collar.position.y = 1.32;
  group.add(collar);

  // Articulated arms with hands (pivoted at shoulder y = 1.24)
  const buildArm = (offsetX: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(offsetX, 1.24, 0);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.058, 0.46, 10),
      topMat,
    );
    sleeve.position.y = -0.23;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), skinMat);
    hand.position.y = -0.5;
    hand.castShadow = true;
    pivot.add(hand);

    return pivot;
  };

  const armX = isFemale ? 0.28 : 0.32;
  const leftArm = buildArm(-armX);
  const rightArm = buildArm(armX);
  group.add(leftArm, rightArm);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10), skinMat);
  neck.position.y = 1.38;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), skinMat);
  head.position.y = 1.6;
  head.castShadow = true;
  group.add(head);

  // Eyes (+Z is face front)
  for (const ex of [-0.075, 0.075]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), eyeWhiteMat);
    sclera.position.set(ex, 1.63, 0.175);
    group.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), pupilMat);
    pupil.position.set(ex, 1.63, 0.202);
    group.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.014, 0.018), hairMat);
    brow.position.set(ex, 1.685, 0.185);
    group.add(brow);
  }

  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 8), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.58, 0.215);
  group.add(nose);

  // Subtle mouth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.015, 0.016), lipMat);
  mouth.position.set(0, 1.515, 0.185);
  group.add(mouth);

  // Ears
  for (const sx of [-0.205, 0.205]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), skinMat);
    ear.position.set(sx, 1.6, 0);
    group.add(ear);
  }

  // Hair styling (male short hair vs female hair + ponytail)
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.218, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairTop.position.set(0, 1.62, -0.01);
  hairTop.castShadow = true;
  group.add(hairTop);

  const hairBack = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.36 : 0.34, isFemale ? 0.28 : 0.16, 0.14),
    hairMat,
  );
  hairBack.position.set(0, isFemale ? 1.51 : 1.56, -0.15);
  group.add(hairBack);

  if (isFemale) {
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.3, 10), hairMat);
    tail.position.set(0, 1.46, -0.26);
    tail.rotation.x = 0.28;
    tail.castShadow = true;
    group.add(tail);

    const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 8, 14), accentMat);
    hairTie.position.set(0, 1.56, -0.22);
    hairTie.rotation.x = Math.PI / 2 - 0.28;
    group.add(hairTie);
  }

  // Optional cap/hat
  if (look.hatColor !== null) {
    const hatMat = new THREE.MeshStandardMaterial({ color: look.hatColor, roughness: 0.78 });
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.22, 0.13, 16),
      hatMat,
    );
    crown.position.set(0, 1.76, -0.005);
    crown.castShadow = true;
    group.add(crown);

    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      hatMat,
    );
    capDome.position.set(0, 1.81, -0.005);
    capDome.scale.y = 0.4;
    group.add(capDome);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.18), hatMat);
    visor.position.set(0, 1.71, 0.18);
    visor.castShadow = true;
    group.add(visor);
  }

  // Courier base satchel + toggleable normal delivery bag
  let deliveryBag: THREE.Group | null = null;
  if (look.showCourierGear) {
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x453121, roughness: 0.85 });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.31), strapMat);
    strap.position.set(0.05, 1.04, 0);
    strap.rotation.z = 0.45;
    group.add(strap);

    const bag = new THREE.Group();
    bag.name = 'normal-delivery-bag';
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xd48e32, roughness: 0.72 });
    const flapMat = new THREE.MeshStandardMaterial({ color: 0xa66418, roughness: 0.75 });
    const parcelMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.82 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.28), bagMat);
    body.position.set(0, 1.04, -0.27);
    body.castShadow = true;
    bag.add(body);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.3), flapMat);
    flap.position.set(0, 1.2, -0.27);
    bag.add(flap);

    // Visible normal-delivery parcel sticking out slightly when carrying
    const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.2), parcelMat);
    parcel.position.set(0, 1.32, -0.27);
    parcel.rotation.z = 0.12;
    parcel.castShadow = true;
    bag.add(parcel);

    // Side strap buckle
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xdcdcdc, roughness: 0.35, metalness: 0.6 }),
    );
    buckle.position.set(0, 1.12, -0.41);
    bag.add(buckle);

    // Default visible sleek bag; parcel inside pops when carrying a delivery
    parcel.visible = false;
    bag.userData = { parcel };
    group.add(bag);
    deliveryBag = bag;
  }

  return { group, leftArm, rightArm, leftLeg, rightLeg, deliveryBag };
}

export function animateHumanoidWalk(
  rig: HumanoidRig,
  cycleTime: number,
  speedRatio: number,
): void {
  const swing = Math.sin(cycleTime) * 0.62 * speedRatio;
  rig.leftLeg.rotation.set(swing, 0, 0);
  rig.rightLeg.rotation.set(-swing, 0, 0);
  rig.leftArm.rotation.set(-swing * 0.85, 0, 0);
  rig.rightArm.rotation.set(swing * 0.85, 0, 0);
}

export function poseHumanoidOnBike(rig: HumanoidRig, steerInput: number): void {
  // Seated upright leaning slightly forward, hands gripping handlebars, legs forward on deck
  rig.leftLeg.rotation.set(-1.15, 0.14, 0);
  rig.rightLeg.rotation.set(-1.15, -0.14, 0);
  rig.leftArm.rotation.set(-1.05, 0.12 - steerInput * 0.2, 0.1);
  rig.rightArm.rotation.set(-1.05, -0.12 - steerInput * 0.2, -0.1);
}

export function animateHumanoidCelebration(
  rig: HumanoidRig,
  kind: 'siuuu' | 'knee-slide' | 'griddy' | 'airplane',
  elapsedSec: number,
): { yOffset: number; yawOffset: number } {
  if (kind === 'siuuu') {
    if (elapsedSec < 0.45) {
      // High jump & 180-degree spin
      const t = elapsedSec / 0.45;
      rig.leftArm.rotation.set(-2.6, 0, 0.35);
      rig.rightArm.rotation.set(-2.6, 0, -0.35);
      rig.leftLeg.rotation.set(0.35, 0, 0);
      rig.rightLeg.rotation.set(-0.25, 0, 0);
      return { yOffset: Math.sin(t * Math.PI) * 1.15, yawOffset: t * Math.PI };
    }
    // Signature landing wide stance with arms swept back & down
    rig.leftArm.rotation.set(0.55, 0, 0.65);
    rig.rightArm.rotation.set(0.55, 0, -0.65);
    rig.leftLeg.rotation.set(0, 0, 0.28);
    rig.rightLeg.rotation.set(0, 0, -0.28);
    return { yOffset: 0, yawOffset: Math.PI };
  }

  if (kind === 'knee-slide') {
    // Low crouch knee slide with fists pumped up
    const pump = Math.sin(elapsedSec * 9) * 0.22;
    rig.leftLeg.rotation.set(1.2, 0, 0.1);
    rig.rightLeg.rotation.set(1.2, 0, -0.1);
    rig.leftArm.rotation.set(-2.4 + pump, 0, 0.25);
    rig.rightArm.rotation.set(-2.4 - pump, 0, -0.25);
    return { yOffset: -0.38, yawOffset: 0 };
  }

  if (kind === 'griddy') {
    // Rhythmic bouncing knee-kick & swinging arms
    const beat = elapsedSec * 11;
    const bounce = Math.abs(Math.sin(beat)) * 0.16;
    rig.leftLeg.rotation.set(Math.sin(beat) * 0.72, 0, 0.1);
    rig.rightLeg.rotation.set(-Math.sin(beat) * 0.72, 0, -0.1);
    rig.leftArm.rotation.set(-1.35 + Math.cos(beat) * 0.45, 0, 0.28);
    rig.rightArm.rotation.set(-1.35 - Math.cos(beat) * 0.45, 0, -0.28);
    return { yOffset: bounce, yawOffset: Math.sin(beat * 0.5) * 0.25 };
  }

  // Airplane: arms spread wide soaring side-to-side
  const bank = Math.sin(elapsedSec * 5) * 0.22;
  rig.leftArm.rotation.set(-0.2, 0, 1.48);
  rig.rightArm.rotation.set(-0.2, 0, -1.48);
  rig.leftLeg.rotation.set(0.28, 0, 0);
  rig.rightLeg.rotation.set(-0.28, 0, 0);
  return { yOffset: 0.08 + Math.abs(Math.sin(elapsedSec * 6)) * 0.08, yawOffset: bank };
}

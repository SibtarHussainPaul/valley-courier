import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PhysicsContext } from '../physics/physicsWorld';
import {
  GRAVITY_MPS2,
  type CharacterGender,
  type InputSnapshot,
  type PlayerMotionState,
  type PlayerSnapshot,
  type Vec3,
} from '../types/state';
import {
  animateHumanoidCelebration,
  animateHumanoidWalk,
  buildHumanoidMesh,
  poseHumanoidOnBike,
  type HumanoidAppearance,
  type HumanoidRig,
} from '../world/characterMesh';
import { getSurfaceHeightAt } from '../world/waterFeatures';
import { buildCargoMesh, type CargoKind } from '../world/cargoShapes';
import type { CelebrationKind } from '../types/state';

const CAPSULE_HALF_HEIGHT = 0.55;
const CAPSULE_RADIUS = 0.35;
const TOTAL_HALF_HEIGHT = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS;
const WALK_SPEED = 5.6;
const RUN_SPEED = 10.2;
const GROUND_ACCEL = 42;
const AIR_ACCEL = 14;
const JUMP_SPEED = 8.4;
const MAX_SLOPE_CLIMB_RAD = (42 * Math.PI) / 180;
const MIN_SLOPE_SLIDE_RAD = (32 * Math.PI) / 180;
const AUTOSTEP_MAX_HEIGHT = 0.42;
const AUTOSTEP_MIN_WIDTH = 0.25;
const SNAP_TO_GROUND_DIST = 0.35;
const SKIN_WIDTH = 0.04;
const TURN_SPEED = 14;

const CELEBRATION_LABELS: Record<CelebrationKind, string> = {
  siuuu: 'SIUUU!',
  'knee-slide': 'Knee Slide!',
  griddy: 'Griddy Dance!',
  airplane: 'Airplane!',
};

function appearanceForGender(gender: CharacterGender): HumanoidAppearance {
  if (gender === 'female') {
    return {
      gender: 'female',
      skinColor: 0xe9c4a6,
      hairColor: 0x3b2618,
      topColor: 0x1e7d75,
      accentColor: 0xd96b43,
      pantsColor: 0x2f3b4a,
      bootColor: 0x4b2e20,
      hatColor: 0xc25532,
      showCourierGear: true,
    };
  }
  return {
    gender: 'male',
    skinColor: 0xe2b793,
    hairColor: 0x261d17,
    topColor: 0xc25532,
    accentColor: 0x2b4d42,
    pantsColor: 0x2f3c49,
    bootColor: 0x2a2420,
    hatColor: 0x274036,
    showCourierGear: true,
  };
}

export interface PlayerController {
  readonly update: (input: InputSnapshot, cameraYaw: number, dt: number) => void;
  readonly syncVisuals: (dt: number) => void;
  readonly syncOnBike: (seatPos: Vec3, headingYaw: number, steerVisual: number) => void;
  readonly playCelebration: (kind: CelebrationKind, durationSec?: number) => void;
  readonly getActiveCelebrationLabel: () => string | null;
  readonly getSnapshot: () => PlayerSnapshot;
  readonly getPosition: () => Vec3;
  readonly getEyePosition: () => Vec3;
  readonly getFocusPoint: (target: THREE.Vector3) => THREE.Vector3;
  readonly getCollider: () => RAPIER.Collider;
  readonly getGender: () => CharacterGender;
  readonly setGender: (gender: CharacterGender) => void;
  readonly setCarryingBag: (carrying: boolean) => void;
  readonly setCargoVisual: (kind: CargoKind | null) => void;
  readonly setVisible: (visible: boolean) => void;
  readonly setMeshVisible: (visible: boolean) => void;
  readonly consumeJumpTriggered: () => boolean;
  readonly teleportTo: (position: Vec3) => void;
  readonly resetToSpawn: () => void;
}

export function createPlayerController(
  scene: THREE.Scene,
  physics: PhysicsContext,
  spawnPosition: Vec3,
  initialGender: CharacterGender,
): PlayerController {
  const bodyDesc = physics.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
    spawnPosition.x,
    spawnPosition.y + TOTAL_HALF_HEIGHT,
    spawnPosition.z,
  );
  const body = physics.world.createRigidBody(bodyDesc);
  const colliderDesc = physics.rapier.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS);
  const collider = physics.world.createCollider(colliderDesc, body);

  const characterController = physics.world.createCharacterController(SKIN_WIDTH);
  characterController.enableAutostep(AUTOSTEP_MAX_HEIGHT, AUTOSTEP_MIN_WIDTH, true);
  characterController.enableSnapToGround(SNAP_TO_GROUND_DIST);
  characterController.setMaxSlopeClimbAngle(MAX_SLOPE_CLIMB_RAD);
  characterController.setMinSlopeSlideAngle(MIN_SLOPE_SLIDE_RAD);

  let currentGender: CharacterGender = initialGender;
  let carryingBag = false;
  let carriedCargoKind: CargoKind | null = null;
  let rig: HumanoidRig = buildHumanoidMesh('courier-player', appearanceForGender(currentGender));
  rig.group.position.set(spawnPosition.x, spawnPosition.y, spawnPosition.z);
  scene.add(rig.group);

  const cargoHoldMount = new THREE.Group();
  cargoHoldMount.position.set(0, 1.05, -0.44);
  cargoHoldMount.scale.setScalar(0.62);
  rig.group.add(cargoHoldMount);

  const velocity = new THREE.Vector3(0, 0, 0);
  const desiredMove = new THREE.Vector3(0, 0, 0);
  const forwardDir = new THREE.Vector3();
  const rightDir = new THREE.Vector3();
  let grounded = false;
  let facingYaw = Math.PI;
  let walkCycleTime = 0;
  let jumpTriggered = false;
  let celebrationKind: CelebrationKind | null = null;
  let celebrationElapsed = 0;
  let celebrationDuration = 0;

  function applyCarryingBagVisual(): void {
    if (rig.deliveryBag === null) {
      return;
    }
    const parcel = rig.deliveryBag.userData['parcel'];
    if (parcel instanceof THREE.Object3D) {
      parcel.visible = carryingBag && carriedCargoKind === null;
    }
    const scale = carryingBag ? 1.18 : 1.0;
    rig.deliveryBag.scale.set(scale, scale, scale);
  }

  function applyCargoHoldVisual(): void {
    cargoHoldMount.clear();
    if (carriedCargoKind !== null) {
      cargoHoldMount.add(buildCargoMesh(carriedCargoKind));
    }
  }

  function setGender(nextGender: CharacterGender): void {
    if (nextGender === currentGender) {
      return;
    }
    const wasVisible = rig.group.visible;
    const prevPos = rig.group.position.clone();
    scene.remove(rig.group);
    currentGender = nextGender;
    rig = buildHumanoidMesh('courier-player', appearanceForGender(currentGender));
    rig.group.position.copy(prevPos);
    rig.group.rotation.y = facingYaw;
    rig.group.visible = wasVisible;
    rig.group.add(cargoHoldMount);
    scene.add(rig.group);
    applyCarryingBagVisual();
    applyCargoHoldVisual();
  }

  function setCarryingBag(nextCarrying: boolean): void {
    carryingBag = nextCarrying;
    applyCarryingBagVisual();
  }

  function setCargoVisual(kind: CargoKind | null): void {
    if (kind === carriedCargoKind) {
      return;
    }
    carriedCargoKind = kind;
    applyCarryingBagVisual();
    applyCargoHoldVisual();
  }

  function playCelebration(kind: CelebrationKind, durationSec = 2.6): void {
    celebrationKind = kind;
    celebrationElapsed = 0;
    celebrationDuration = durationSec;
  }

  function update(input: InputSnapshot, cameraYaw: number, dt: number): void {
    if (dt <= 0) {
      throw new Error(`Player update requires positive dt, received ${dt}`);
    }

    if (celebrationKind !== null) {
      celebrationElapsed += dt;
      if (celebrationElapsed >= celebrationDuration) {
        celebrationKind = null;
      }
    }

    computeDesiredHorizontalDirection(input, cameraYaw, forwardDir, rightDir, desiredMove);
    const targetSpeed = input.run ? RUN_SPEED : WALK_SPEED;
    const targetVx = desiredMove.x * targetSpeed;
    const targetVz = desiredMove.z * targetSpeed;
    const accel = grounded ? GROUND_ACCEL : AIR_ACCEL;

    velocity.x = moveToward(velocity.x, targetVx, accel * dt);
    velocity.z = moveToward(velocity.z, targetVz, accel * dt);

    if (grounded && input.jumpPressed) {
      velocity.y = JUMP_SPEED;
      grounded = false;
      jumpTriggered = true;
    } else if (grounded && velocity.y < 0) {
      velocity.y = -2;
    } else {
      velocity.y += GRAVITY_MPS2 * dt;
    }

    const desiredTranslation = {
      x: velocity.x * dt,
      y: velocity.y * dt,
      z: velocity.z * dt,
    };

    characterController.computeColliderMovement(collider, desiredTranslation);
    const corrected = characterController.computedMovement();
    grounded = characterController.computedGrounded();

    if (grounded && velocity.y < 0) {
      velocity.y = -0.5;
    }

    const current = body.translation();
    const nextX = current.x + corrected.x;
    const nextZ = current.z + corrected.z;
    const surfaceY = getSurfaceHeightAt(nextX, nextZ);
    const minBodyY = surfaceY + TOTAL_HALF_HEIGHT;
    let nextY = current.y + corrected.y;
    if (nextY <= minBodyY && velocity.y <= 0) {
      nextY = minBodyY;
      grounded = true;
      velocity.y = -0.5;
    }

    body.setNextKinematicTranslation({
      x: nextX,
      y: nextY,
      z: nextZ,
    });

    if (desiredMove.lengthSq() > 0.0001) {
      const targetYaw = Math.atan2(desiredMove.x, desiredMove.z);
      facingYaw = dampAngle(facingYaw, targetYaw, TURN_SPEED * dt);
    }
  }

  function syncVisuals(dt: number): void {
    const pos = body.translation();
    const footY = pos.y - TOTAL_HALF_HEIGHT;
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);

    if (celebrationKind !== null) {
      const offset = animateHumanoidCelebration(rig, celebrationKind, celebrationElapsed);
      rig.group.position.set(pos.x, footY + offset.yOffset, pos.z);
      rig.group.rotation.y = facingYaw + offset.yawOffset;
      return;
    }

    const moving = grounded && horizontalSpeed > 0.35;
    if (moving) {
      walkCycleTime += dt * (horizontalSpeed * 1.45);
      animateHumanoidWalk(rig, walkCycleTime, Math.min(1, horizontalSpeed / RUN_SPEED + 0.25));
    } else if (!grounded) {
      rig.leftLeg.rotation.set(0.28, 0, 0);
      rig.rightLeg.rotation.set(-0.22, 0, 0);
      rig.leftArm.rotation.set(-0.35, 0, 0);
      rig.rightArm.rotation.set(-0.35, 0, 0);
    } else {
      walkCycleTime = 0;
      animateHumanoidWalk(rig, 0, 0);
    }

    const bobOffset = moving ? Math.abs(Math.sin(walkCycleTime)) * 0.045 : 0;
    rig.group.position.set(pos.x, footY + bobOffset, pos.z);
    rig.group.rotation.y = facingYaw;
  }

  function syncOnBike(seatPos: Vec3, headingYaw: number, steerVisual: number): void {
    celebrationKind = null;
    rig.group.position.set(seatPos.x, seatPos.y, seatPos.z);
    rig.group.rotation.y = headingYaw;
    poseHumanoidOnBike(rig, steerVisual);
  }

  function getSnapshot(): PlayerSnapshot {
    const pos = body.translation();
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
    return {
      position: {
        x: pos.x,
        y: pos.y - TOTAL_HALF_HEIGHT,
        z: pos.z,
      },
      horizontalSpeed,
      verticalSpeed: velocity.y,
      grounded,
      motionState: classifyMotionState(grounded, horizontalSpeed),
    };
  }

  function getPosition(): Vec3 {
    const pos = body.translation();
    return { x: pos.x, y: pos.y - TOTAL_HALF_HEIGHT, z: pos.z };
  }

  function getEyePosition(): Vec3 {
    const pos = body.translation();
    return { x: pos.x, y: pos.y - TOTAL_HALF_HEIGHT + 1.6, z: pos.z };
  }

  function getFocusPoint(target: THREE.Vector3): THREE.Vector3 {
    const pos = body.translation();
    return target.set(pos.x, pos.y + 0.52, pos.z);
  }

  function setVisible(visible: boolean): void {
    rig.group.visible = visible;
    collider.setEnabled(visible);
  }

  function setMeshVisible(visible: boolean): void {
    rig.group.visible = visible;
  }

  function consumeJumpTriggered(): boolean {
    const wasTriggered = jumpTriggered;
    jumpTriggered = false;
    return wasTriggered;
  }

  function teleportTo(position: Vec3): void {
    const targetY = Math.max(position.y, getSurfaceHeightAt(position.x, position.z));
    velocity.set(0, 0, 0);
    grounded = false;
    celebrationKind = null;
    body.setNextKinematicTranslation({
      x: position.x,
      y: targetY + TOTAL_HALF_HEIGHT,
      z: position.z,
    });
    body.setTranslation(
      {
        x: position.x,
        y: targetY + TOTAL_HALF_HEIGHT,
        z: position.z,
      },
      true,
    );
    rig.group.position.set(position.x, targetY, position.z);
  }

  function resetToSpawn(): void {
    facingYaw = Math.PI;
    teleportTo(spawnPosition);
    rig.group.rotation.y = facingYaw;
  }

  return {
    update,
    syncVisuals,
    syncOnBike,
    playCelebration,
    getActiveCelebrationLabel: () =>
      celebrationKind === null ? null : CELEBRATION_LABELS[celebrationKind],
    getSnapshot,
    getPosition,
    getEyePosition,
    getFocusPoint,
    getCollider: () => collider,
    getGender: () => currentGender,
    setGender,
    setCarryingBag,
    setCargoVisual,
    setVisible,
    setMeshVisible,
    consumeJumpTriggered,
    teleportTo,
    resetToSpawn,
  };
}

function classifyMotionState(grounded: boolean, horizontalSpeed: number): PlayerMotionState {
  if (!grounded) {
    return 'Airborne';
  }
  if (horizontalSpeed > WALK_SPEED + 0.8) {
    return 'Running';
  }
  return 'Grounded';
}

function computeDesiredHorizontalDirection(
  input: InputSnapshot,
  cameraYaw: number,
  forwardOut: THREE.Vector3,
  rightOut: THREE.Vector3,
  resultOut: THREE.Vector3,
): void {
  forwardOut.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
  rightOut.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
  resultOut.set(0, 0, 0);
  resultOut.addScaledVector(forwardOut, input.forward);
  resultOut.addScaledVector(rightOut, input.right);
  if (resultOut.lengthSq() > 1) {
    resultOut.normalize();
  }
}

function moveToward(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) {
    return target;
  }
  return current + Math.sign(diff) * maxDelta;
}

function dampAngle(current: number, target: number, maxStep: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) {
    diff += Math.PI * 2;
  }
  if (Math.abs(diff) <= maxStep) {
    return target;
  }
  return current + Math.sign(diff) * maxStep;
}

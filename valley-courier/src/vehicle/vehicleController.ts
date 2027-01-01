import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PhysicsContext } from '../physics/physicsWorld';
import type { InputSnapshot, Vec3, VehicleSpec } from '../types/state';
import { getBridgePitchAt, getSurfaceHeightAt } from '../world/waterFeatures';
import { buildCargoMesh, type CargoKind } from '../world/cargoShapes';

const COAST_DRAG = 5.5;
const SKIN_WIDTH = 0.05;

export interface VehicleUpdateResult {
  readonly fuelBurned: number;
  readonly hitWall: boolean;
  readonly yawDelta: number;
}

export interface VehicleController {
  readonly spec: VehicleSpec;
  readonly update: (input: InputSnapshot, unlimitedFuel: boolean, dt: number) => VehicleUpdateResult;
  readonly syncVisuals: () => void;
  readonly setHeadlightsOn: (on: boolean) => void;
  readonly setCargoVisual: (kind: CargoKind | null) => void;
  readonly getPosition: () => Vec3;
  readonly getHeadingYaw: () => number;
  readonly getSpeedMps: () => number;
  readonly getFuelLiters: () => number;
  readonly setFuelLiters: (liters: number) => void;
  readonly getMaxFuelLiters: () => number;
  readonly refuel: (liters: number) => number;
  readonly getSteerVisual: () => number;
  readonly getSeatPosition: () => Vec3;
  readonly getFocusPoint: (target: THREE.Vector3) => THREE.Vector3;
  readonly getCabEyePosition: () => Vec3;
  readonly getExitPoint: () => Vec3;
  readonly teleportTo: (position: Vec3, yaw: number) => void;
  readonly getCollider: () => RAPIER.Collider;
}

export function createVehicleController(
  scene: THREE.Scene,
  physics: PhysicsContext,
  spec: VehicleSpec,
): VehicleController {
  const bodyCenterY = spec.halfHeight + 0.08;
  const quat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    spec.initialYaw,
  );

  const bodyDesc = physics.rapier.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(spec.spawn.x, bodyCenterY, spec.spawn.z)
    .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
  const body = physics.world.createRigidBody(bodyDesc);
  const colliderDesc = physics.rapier.ColliderDesc.cuboid(
    spec.halfWidth,
    spec.halfHeight,
    spec.halfLength,
  );
  const collider = physics.world.createCollider(colliderDesc, body);

  const characterController = physics.world.createCharacterController(SKIN_WIDTH);
  characterController.setMaxSlopeClimbAngle((25 * Math.PI) / 180);

  const { root, wheels, frontSteerPivots } = buildVehicleMesh(spec);
  root.position.set(spec.spawn.x, 0, spec.spawn.z);
  root.rotation.y = spec.initialYaw;
  scene.add(root);

  // Real forward headlight beam + bright cone glow for night driving (on ALL cars AND the scooter!)
  const headlightBeam = new THREE.SpotLight(0xfff1c4, 0, 42, Math.PI / 5, 0.5, 1.2);
  headlightBeam.position.set(0, spec.kind === 'scooter' ? 1.1 : 0.9, spec.halfLength + 0.1);
  const beamTarget = new THREE.Object3D();
  beamTarget.position.set(0, 0.1, spec.halfLength + 18);
  root.add(beamTarget);
  headlightBeam.target = beamTarget;
  root.add(headlightBeam);

  // Sleek flattened headlight beam skimming the road (on ALL cars AND the scooter!)
  const headGlowCone = new THREE.Mesh(
    new THREE.ConeGeometry(
      spec.kind === 'scooter' ? 1.25 : 2.15,
      spec.kind === 'scooter' ? 7.5 : 11.5,
      14,
      1,
      true,
    ),
    new THREE.MeshBasicMaterial({
      color: 0xfff3c8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  headGlowCone.rotation.x = -Math.PI / 2;
  headGlowCone.scale.set(1, 1, 0.18);
  headGlowCone.position.set(0, 0.34, spec.halfLength + (spec.kind === 'scooter' ? 3.8 : 5.8));
  root.add(headGlowCone);

  let fuelLiters: number = spec.startingFuelLiters;
  let headingYaw = spec.initialYaw;
  let forwardSpeed = 0;
  let wheelSpin = 0;
  let steerVisual = 0;
  const tempQuat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);

  function refuel(liters: number): number {
    if (liters < 0 || !Number.isFinite(liters)) {
      throw new Error(`refuel requires non-negative finite liters, received ${liters}`);
    }
    const before = fuelLiters;
    fuelLiters = Math.min(spec.maxFuelLiters, fuelLiters + liters);
    return fuelLiters - before;
  }

  function setFuelLiters(liters: number): void {
    if (!Number.isFinite(liters)) {
      throw new Error(`setFuelLiters requires finite number, received ${liters}`);
    }
    fuelLiters = Math.max(0, Math.min(spec.maxFuelLiters, liters));
  }

  function setHeadlightsOn(on: boolean): void {
    headlightBeam.intensity = on ? (spec.kind === 'scooter' ? 38 : 65) : 0;
    const mat = headGlowCone.material as THREE.MeshBasicMaterial;
    mat.opacity = on ? 0.08 : 0;
  }

  // Dedicated cargo mount point so the exact object shape rides on the truck bed / van roof / rack
  const cargoMount = new THREE.Group();
  if (spec.kind === 'pickup') {
    cargoMount.position.set(0, 1.38, -1.15);
    cargoMount.scale.setScalar(1.25);
  } else if (spec.kind === 'van') {
    cargoMount.position.set(0, 2.68, -0.3);
    cargoMount.scale.setScalar(1.35);
  } else if (spec.kind === 'scooter') {
    cargoMount.position.set(0, 1.05, -0.82);
    cargoMount.scale.setScalar(0.68);
  } else {
    cargoMount.position.set(0, 1.68, -0.15);
    cargoMount.scale.setScalar(0.95);
  }
  root.add(cargoMount);
  let currentCargoKind: CargoKind | null = null;

  function setCargoVisual(kind: CargoKind | null): void {
    if (kind === currentCargoKind) {
      return;
    }
    currentCargoKind = kind;
    cargoMount.clear();
    if (kind !== null) {
      const mesh = buildCargoMesh(kind);
      cargoMount.add(mesh);
    }
  }

  function update(input: InputSnapshot, unlimitedFuel: boolean, dt: number): VehicleUpdateResult {
    if (dt <= 0) {
      throw new Error(`Vehicle update requires positive dt, received ${dt}`);
    }

    const hasFuel = unlimitedFuel || fuelLiters > 0;
    const throttle = input.forward;
    const braking = input.jumpHeld;
    const maxSpeed = input.run ? spec.maxBoostSpeed : spec.maxForwardSpeed;
    const accelRate = input.run ? spec.boostAccelRate : spec.accelRate;

    if (braking) {
      forwardSpeed = moveToward(forwardSpeed, 0, spec.brakeRate * 1.35 * dt);
    } else if (throttle > 0 && hasFuel) {
      forwardSpeed =
        forwardSpeed < 0
          ? moveToward(forwardSpeed, 0, spec.brakeRate * dt)
          : moveToward(forwardSpeed, maxSpeed, accelRate * dt);
    } else if (throttle < 0 && hasFuel) {
      forwardSpeed =
        forwardSpeed > 0
          ? moveToward(forwardSpeed, 0, spec.brakeRate * dt)
          : moveToward(forwardSpeed, spec.maxReverseSpeed, accelRate * 0.75 * dt);
    } else {
      forwardSpeed = moveToward(forwardSpeed, 0, COAST_DRAG * dt);
    }

    const prevYaw = headingYaw;
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / 7);
    const reverseSign = forwardSpeed >= 0 ? 1 : -1;
    const steerInput = -input.right;
    if (Math.abs(forwardSpeed) > 0.25) {
      headingYaw += steerInput * spec.turnRateRad * speedRatio * reverseSign * dt;
    }
    const yawDelta = headingYaw - prevYaw;
    steerVisual = THREE.MathUtils.lerp(steerVisual, steerInput * 0.44, Math.min(1, dt * 12));

    const desiredTranslation = {
      x: Math.sin(headingYaw) * forwardSpeed * dt,
      y: 0,
      z: Math.cos(headingYaw) * forwardSpeed * dt,
    };

    characterController.computeColliderMovement(collider, desiredTranslation);
    const corrected = characterController.computedMovement();

    const desiredDist = Math.hypot(desiredTranslation.x, desiredTranslation.z);
    const actualDist = Math.hypot(corrected.x, corrected.z);
    const hitWall = desiredDist > 0.01 && actualDist < desiredDist * 0.55;
    if (hitWall) {
      forwardSpeed *= 0.35;
    }

    const current = body.translation();
    const nextX = current.x + corrected.x;
    const nextZ = current.z + corrected.z;
    const nextDeckY = getSurfaceHeightAt(nextX, nextZ);

    tempQuat.setFromAxisAngle(upAxis, headingYaw);
    body.setNextKinematicTranslation({
      x: nextX,
      y: bodyCenterY + nextDeckY,
      z: nextZ,
    });
    body.setNextKinematicRotation({
      x: tempQuat.x,
      y: tempQuat.y,
      z: tempQuat.z,
      w: tempQuat.w,
    });

    wheelSpin += (forwardSpeed * dt) / spec.wheelRadius;

    let fuelBurned = 0;
    if (!unlimitedFuel && fuelLiters > 0 && throttle !== 0) {
      fuelBurned = actualDist * spec.fuelBurnPerMeter + spec.fuelIdleBurn * dt;
      if (input.run && throttle > 0) {
        fuelBurned *= 1.35;
      }
      fuelBurned = Math.min(fuelLiters, fuelBurned);
      fuelLiters = Math.max(0, fuelLiters - fuelBurned);
    }

    return { fuelBurned, hitWall, yawDelta };
  }

  function syncVisuals(): void {
    const pos = body.translation();
    const deckY = getSurfaceHeightAt(pos.x, pos.z);
    const pitch = getBridgePitchAt(pos.x, pos.z, headingYaw);
    root.position.set(pos.x, deckY, pos.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(pitch, headingYaw, 0);
    for (const pivot of frontSteerPivots) {
      pivot.rotation.y = steerVisual;
    }
    for (const wheel of wheels) {
      wheel.rotation.x = wheelSpin;
    }
  }

  function getPosition(): Vec3 {
    const pos = body.translation();
    return { x: pos.x, y: getSurfaceHeightAt(pos.x, pos.z), z: pos.z };
  }

  function getSeatPosition(): Vec3 {
    const pos = body.translation();
    const deckY = getSurfaceHeightAt(pos.x, pos.z);
    return {
      x: pos.x + Math.sin(headingYaw) * -0.18,
      y: deckY + 0.42,
      z: pos.z + Math.cos(headingYaw) * -0.18,
    };
  }

  function getFocusPoint(target: THREE.Vector3): THREE.Vector3 {
    const pos = body.translation();
    const deckY = getSurfaceHeightAt(pos.x, pos.z);
    return target.set(pos.x, deckY + spec.halfHeight + 0.95, pos.z);
  }

  function getCabEyePosition(): Vec3 {
    const pos = body.translation();
    const deckY = getSurfaceHeightAt(pos.x, pos.z);
    return {
      x: pos.x + Math.sin(headingYaw) * spec.cabEyeForward,
      y: deckY + spec.cabEyeHeight,
      z: pos.z + Math.cos(headingYaw) * spec.cabEyeForward,
    };
  }

  function getExitPoint(): Vec3 {
    const pos = body.translation();
    const leftX = Math.cos(headingYaw);
    const leftZ = -Math.sin(headingYaw);
    const ex = pos.x + leftX * spec.exitOffset;
    const ez = pos.z + leftZ * spec.exitOffset;
    return {
      x: ex,
      y: getSurfaceHeightAt(ex, ez) + 0.1,
      z: ez,
    };
  }

  function teleportTo(position: Vec3, yaw: number): void {
    headingYaw = yaw;
    forwardSpeed = 0;
    const deckY = getSurfaceHeightAt(position.x, position.z);
    tempQuat.setFromAxisAngle(upAxis, yaw);
    body.setNextKinematicTranslation({ x: position.x, y: bodyCenterY + deckY, z: position.z });
    body.setTranslation({ x: position.x, y: bodyCenterY + deckY, z: position.z }, true);
    body.setNextKinematicRotation({ x: tempQuat.x, y: tempQuat.y, z: tempQuat.z, w: tempQuat.w });
    body.setRotation({ x: tempQuat.x, y: tempQuat.y, z: tempQuat.z, w: tempQuat.w }, true);
    root.position.set(position.x, deckY, position.z);
    root.rotation.set(0, yaw, 0);
  }

  return {
    spec,
    update,
    syncVisuals,
    setHeadlightsOn,
    setCargoVisual,
    getPosition,
    getHeadingYaw: () => headingYaw,
    getSpeedMps: () => forwardSpeed,
    getFuelLiters: () => fuelLiters,
    setFuelLiters,
    getMaxFuelLiters: () => spec.maxFuelLiters,
    refuel,
    getSteerVisual: () => steerVisual,
    getSeatPosition,
    getFocusPoint,
    getCabEyePosition,
    getExitPoint,
    teleportTo,
    getCollider: () => collider,
  };
}

function moveToward(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) {
    return target;
  }
  return current + Math.sign(diff) * maxDelta;
}

interface VehicleMeshBundle {
  readonly root: THREE.Group;
  readonly wheels: readonly THREE.Mesh[];
  readonly frontSteerPivots: readonly THREE.Group[];
}

function addWheelSet(
  root: THREE.Group,
  radius: number,
  width: number,
  coords: readonly (readonly [number, number, boolean])[],
): { wheels: THREE.Mesh[]; frontSteerPivots: THREE.Group[] } {
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.4, metalness: 0.5 });
  const wheels: THREE.Mesh[] = [];
  const frontSteerPivots: THREE.Group[] = [];

  for (const [wx, wz, isFront] of coords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, radius, wz);
    root.add(pivot);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    pivot.add(tire);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.02, 10),
      rimMat,
    );
    hub.rotation.z = Math.PI / 2;
    pivot.add(hub);

    wheels.push(tire);
    if (isFront) {
      frontSteerPivots.push(pivot);
    }
  }

  return { wheels, frontSteerPivots };
}

function addLights(root: THREE.Group, halfW: number, halfL: number, y: number): void {
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff4c8,
    emissive: 0xffe69a,
    emissiveIntensity: 0.75,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xd93a32,
    emissive: 0x99221c,
    emissiveIntensity: 0.55,
  });
  for (const sx of [-halfW, halfW]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), headMat);
    head.position.set(sx, y, halfL);
    root.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.1), tailMat);
    tail.position.set(sx, y, -halfL);
    root.add(tail);
  }
}

function buildVehicleMesh(spec: VehicleSpec): VehicleMeshBundle {
  if (spec.kind === 'scooter') {
    return buildScooterMesh(spec);
  }
  if (spec.kind === 'van') {
    return buildVanMesh(spec);
  }
  if (spec.kind === 'rally') {
    return buildRallyMesh(spec, 0xe0a124, 0x24282e);
  }
  if (spec.kind === 'gt') {
    return buildRallyMesh(spec, 0xc92a2a, 0xf4f4f2);
  }
  if (spec.kind === 'apex') {
    return buildRallyMesh(spec, 0x169bd7, 0x1d232b);
  }
  return buildPickupMesh(spec);
}

function buildPickupMesh(spec: VehicleSpec): VehicleMeshBundle {
  const root = new THREE.Group();
  root.name = `vehicle-${spec.id}`;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a5c46, roughness: 0.52, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xede6d6, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8fb5c9, roughness: 0.2, metalness: 0.35 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xc28a49, roughness: 0.82 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.45), bodyMat);
  chassis.position.set(0, 0.82, 0);
  chassis.castShadow = true;
  root.add(chassis);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 4.48), trimMat);
  stripe.position.set(0, 0.88, 0);
  root.add(stripe);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.96, 1.85), trimMat);
  cab.position.set(0, 1.62, 0.32);
  cab.castShadow = true;
  root.add(cab);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 1.9), bodyMat);
  roof.position.set(0, 2.13, 0.32);
  root.add(roof);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 0.12), glassMat);
  windshield.position.set(0, 1.66, 1.24);
  root.add(windshield);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.12), glassMat);
  rearWin.position.set(0, 1.66, -0.58);
  root.add(rearWin);

  const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.72), crateMat);
  crateA.position.set(-0.4, 1.48, -1.15);
  crateA.castShadow = true;
  root.add(crateA);

  const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.5, 0.64), crateMat);
  crateB.position.set(0.42, 1.42, -1.35);
  crateB.castShadow = true;
  root.add(crateB);

  addLights(root, 0.72, 2.24, 0.92);
  const { wheels, frontSteerPivots } = addWheelSet(root, spec.wheelRadius, 0.34, [
    [-1.02, 1.42, true],
    [1.02, 1.42, true],
    [-1.02, -1.38, false],
    [1.02, -1.38, false],
  ]);
  return { root, wheels, frontSteerPivots };
}

function buildScooterMesh(spec: VehicleSpec): VehicleMeshBundle {
  const root = new THREE.Group();
  root.name = `vehicle-${spec.id}`;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc94238, roughness: 0.45, metalness: 0.22 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.75 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x453122, roughness: 0.85 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xd99b3d, roughness: 0.7 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 1.45), trimMat);
  deck.position.set(0, 0.4, 0);
  deck.castShadow = true;
  root.add(deck);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.88), bodyMat);
  body.position.set(0, 0.68, -0.34);
  body.castShadow = true;
  root.add(body);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.74), seatMat);
  seat.position.set(0, 0.95, -0.25);
  root.add(seat);

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.78, 0.24), bodyMat);
  stem.position.set(0, 0.84, 0.56);
  stem.rotation.x = -0.2;
  stem.castShadow = true;
  root.add(stem);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.08), trimMat);
  bar.position.set(0, 1.24, 0.48);
  root.add(bar);

  // Rear courier delivery box
  const parcelBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.48), boxMat);
  parcelBox.position.set(0, 1.22, -0.78);
  parcelBox.castShadow = true;
  root.add(parcelBox);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0xffe69a, emissiveIntensity: 0.8 }),
  );
  head.position.set(0, 1.12, 0.68);
  root.add(head);

  const { wheels, frontSteerPivots } = addWheelSet(root, spec.wheelRadius, 0.18, [
    [0, 0.72, true],
    [0, -0.68, false],
  ]);
  return { root, wheels, frontSteerPivots };
}

function buildVanMesh(spec: VehicleSpec): VehicleMeshBundle {
  const root = new THREE.Group();
  root.name = `vehicle-${spec.id}`;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x356991, roughness: 0.5, metalness: 0.15 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8fb5c9, roughness: 0.2, metalness: 0.35 });

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.98, 3.6), whiteMat);
  cargo.position.set(0, 1.48, -0.82);
  cargo.castShadow = true;
  root.add(cargo);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.34, 3.64), bodyMat);
  stripe.position.set(0, 1.18, -0.82);
  root.add(stripe);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.72, 1.62), bodyMat);
  cab.position.set(0, 1.32, 1.72);
  cab.castShadow = true;
  root.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 0.12), glassMat);
  windshield.position.set(0, 1.72, 2.5);
  root.add(windshield);

  addLights(root, 0.78, 2.56, 0.82);
  const { wheels, frontSteerPivots } = addWheelSet(root, spec.wheelRadius, 0.36, [
    [-1.08, 1.68, true],
    [1.08, 1.68, true],
    [-1.08, -1.68, false],
    [1.08, -1.68, false],
  ]);
  return { root, wheels, frontSteerPivots };
}

function buildRallyMesh(
  spec: VehicleSpec,
  bodyColor: number,
  accentColor: number,
): VehicleMeshBundle {
  const root = new THREE.Group();
  root.name = `vehicle-${spec.id}`;
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.36, metalness: 0.32 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.52, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7ea5ba, roughness: 0.18, metalness: 0.4 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 4.35), bodyMat);
  lower.position.set(0, 0.62, 0);
  lower.castShadow = true;
  root.add(lower);

  const racingStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 4.37), accentMat);
  racingStripe.position.set(0, 0.63, 0);
  root.add(racingStripe);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.64, 2.0), accentMat);
  cabin.position.set(0, 1.18, -0.15);
  cabin.castShadow = true;
  root.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.12), glassMat);
  windshield.position.set(0, 1.18, 0.85);
  root.add(windshield);

  // Rear wing spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 0.42), accentMat);
  wing.position.set(0, 1.24, -1.96);
  wing.castShadow = true;
  root.add(wing);
  for (const sx of [-0.66, 0.66]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.22), accentMat);
    strut.position.set(sx, 1.04, -1.92);
    root.add(strut);
  }

  addLights(root, 0.66, 2.2, 0.68);
  const { wheels, frontSteerPivots } = addWheelSet(root, spec.wheelRadius, 0.34, [
    [-0.96, 1.38, true],
    [0.96, 1.38, true],
    [-0.96, -1.36, false],
    [0.96, -1.36, false],
  ]);
  return { root, wheels, frontSteerPivots };
}

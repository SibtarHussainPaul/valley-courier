import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { castStaticRay, type PhysicsContext } from '../physics/physicsWorld';
import type { CameraViewMode, InputSnapshot, Vec3 } from '../types/state';

const MOUSE_SENSITIVITY = 0.0024;
const MIN_PITCH_TPP = -0.35;
const MAX_PITCH_TPP = 1.15;
const MIN_PITCH_FPP = -1.05;
const MAX_PITCH_FPP = 1.05;
const MIN_ARM_DISTANCE = 1.0;
const WALL_PADDING = 0.35;
const CAMERA_SMOOTH_RATE = 18;

export interface ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly getYaw: () => number;
  readonly getViewMode: () => CameraViewMode;
  readonly toggleViewMode: () => CameraViewMode;
  readonly setYaw: (nextYaw: number) => void;
  readonly updateThirdPerson: (
    input: InputSnapshot,
    focusPoint: Vec3,
    excludeCollider: RAPIER.Collider,
    armDistance: number,
    dt: number,
  ) => void;
  readonly updateFirstPerson: (
    input: InputSnapshot,
    eyePosition: Vec3,
    dt: number,
  ) => void;
  readonly resize: (width: number, height: number) => void;
}

export function createThirdPersonCamera(
  physics: PhysicsContext,
  width: number,
  height: number,
): ThirdPersonCamera {
  if (width <= 0 || height <= 0) {
    throw new Error(`Camera viewport dimensions must be positive: ${width}x${height}`);
  }

  const camera = new THREE.PerspectiveCamera(64, width / height, 0.08, 1180);
  let viewMode: CameraViewMode = 'TPP';
  let yaw = 0;
  let pitch = 0.28;
  let currentDistance = 5.6;

  const offsetDir = new THREE.Vector3();
  const focusVec = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  function applyLookDelta(input: InputSnapshot, minPitch: number, maxPitch: number): void {
    yaw -= input.lookDeltaX * MOUSE_SENSITIVITY;
    pitch = THREE.MathUtils.clamp(
      pitch + input.lookDeltaY * MOUSE_SENSITIVITY,
      minPitch,
      maxPitch,
    );
  }

  function updateThirdPerson(
    input: InputSnapshot,
    focusPoint: Vec3,
    excludeCollider: RAPIER.Collider,
    armDistance: number,
    dt: number,
  ): void {
    if (dt <= 0) {
      throw new Error(`Camera update requires positive dt, received ${dt}`);
    }
    if (armDistance <= 0) {
      throw new Error(`Camera armDistance must be positive, received ${armDistance}`);
    }

    applyLookDelta(input, MIN_PITCH_TPP, MAX_PITCH_TPP);

    const cosPitch = Math.cos(pitch);
    offsetDir
      .set(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch)
      .normalize();

    const hitDistance = castStaticRay(
      physics,
      focusPoint,
      { x: offsetDir.x, y: offsetDir.y, z: offsetDir.z },
      armDistance,
      excludeCollider,
    );

    const targetDistance =
      hitDistance === null
        ? armDistance
        : Math.max(MIN_ARM_DISTANCE, hitDistance - WALL_PADDING);

    const blend = 1 - Math.exp(-CAMERA_SMOOTH_RATE * dt);
    currentDistance =
      targetDistance < currentDistance
        ? targetDistance
        : THREE.MathUtils.lerp(currentDistance, targetDistance, blend);

    focusVec.set(focusPoint.x, focusPoint.y, focusPoint.z);
    desiredPos.copy(focusVec).addScaledVector(offsetDir, currentDistance);
    camera.position.copy(desiredPos);
    camera.lookAt(focusVec);
  }

  function updateFirstPerson(
    input: InputSnapshot,
    eyePosition: Vec3,
    dt: number,
  ): void {
    if (dt <= 0) {
      throw new Error(`First-person camera update requires positive dt, received ${dt}`);
    }
    applyLookDelta(input, MIN_PITCH_FPP, MAX_PITCH_FPP);

    const cosPitch = Math.cos(pitch);
    // Notice sign flip from orbit offset: forward look vector points along (-sin yaw, -sin pitch, -cos yaw)
    lookTarget.set(
      eyePosition.x - Math.sin(yaw) * cosPitch * 10,
      eyePosition.y - Math.sin(pitch) * 10,
      eyePosition.z - Math.cos(yaw) * cosPitch * 10,
    );

    camera.position.set(eyePosition.x, eyePosition.y, eyePosition.z);
    camera.lookAt(lookTarget);
  }

  function toggleViewMode(): CameraViewMode {
    viewMode = viewMode === 'TPP' ? 'FPP' : 'TPP';
    pitch = viewMode === 'FPP' ? 0.04 : 0.28;
    return viewMode;
  }

  function resize(nextWidth: number, nextHeight: number): void {
    if (nextWidth <= 0 || nextHeight <= 0) {
      return;
    }
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
  }

  return {
    camera,
    getYaw: () => yaw,
    getViewMode: () => viewMode,
    toggleViewMode,
    setYaw: (nextYaw: number) => {
      yaw = nextYaw;
    },
    updateThirdPerson,
    updateFirstPerson,
    resize,
  };
}

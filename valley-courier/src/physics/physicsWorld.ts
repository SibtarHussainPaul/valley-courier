import RAPIER from '@dimforge/rapier3d-compat';
import { GRAVITY_MPS2, type Vec3 } from '../types/state';

export interface PhysicsContext {
  readonly world: RAPIER.World;
  readonly rapier: typeof RAPIER;
}

export async function createPhysicsContext(): Promise<PhysicsContext> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: GRAVITY_MPS2, z: 0 });
  return { world, rapier: RAPIER };
}

export function stepPhysicsWorld(context: PhysicsContext, dt: number): void {
  if (dt <= 0) {
    throw new Error(`Physics step requires positive dt, received ${dt}`);
  }
  context.world.timestep = dt;
  context.world.step();
}

export function addFixedBoxCollider(
  context: PhysicsContext,
  size: Vec3,
  position: Vec3,
  quaternion: { x: number; y: number; z: number; w: number },
): RAPIER.Collider {
  if (size.x <= 0 || size.y <= 0 || size.z <= 0) {
    throw new Error(`Box collider dimensions must be positive: (${size.x}, ${size.y}, ${size.z})`);
  }
  const bodyDesc = context.rapier.RigidBodyDesc.fixed()
    .setTranslation(position.x, position.y, position.z)
    .setRotation(quaternion);
  const body = context.world.createRigidBody(bodyDesc);
  const colliderDesc = context.rapier.ColliderDesc.cuboid(
    size.x / 2,
    size.y / 2,
    size.z / 2,
  );
  return context.world.createCollider(colliderDesc, body);
}

export function addFixedCylinderCollider(
  context: PhysicsContext,
  radius: number,
  height: number,
  position: Vec3,
): RAPIER.Collider {
  if (radius <= 0 || height <= 0) {
    throw new Error(`Cylinder collider must have positive dimensions: r=${radius}, h=${height}`);
  }
  const bodyDesc = context.rapier.RigidBodyDesc.fixed().setTranslation(
    position.x,
    position.y,
    position.z,
  );
  const body = context.world.createRigidBody(bodyDesc);
  const colliderDesc = context.rapier.ColliderDesc.cylinder(height / 2, radius);
  return context.world.createCollider(colliderDesc, body);
}

export function castStaticRay(
  context: PhysicsContext,
  origin: Vec3,
  direction: Vec3,
  maxDistance: number,
  excludeCollider: RAPIER.Collider,
): number | null {
  if (maxDistance <= 0) {
    throw new Error(`Ray maxDistance must be positive, received ${maxDistance}`);
  }
  const ray = new context.rapier.Ray(origin, direction);
  const hit = context.world.castRay(
    ray,
    maxDistance,
    true,
    context.rapier.QueryFilterFlags.ONLY_FIXED,
    undefined,
    excludeCollider,
  );
  if (hit === null) {
    return null;
  }
  return hit.timeOfImpact;
}

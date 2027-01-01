import * as THREE from 'three';
import { addFixedBoxCollider, type PhysicsContext } from '../physics/physicsWorld';
import type { RaceHudInfo, Vec3 } from '../types/state';

export const RACE_CONFIG = {
  entryFee: 30,
  totalLaps: 3,
  prizes: [120, 60, 30, 0] as const,
  entryPosition: { x: 186, y: 0, z: 22 } satisfies Vec3,
  entryRadius: 8.5,
  center: { x: 248, y: 0, z: 0 } satisfies Vec3,
  halfWidthX: 34,
  halfLengthZ: 68,
} as const;

interface AiRacer {
  readonly name: string;
  readonly mesh: THREE.Group;
  readonly baseSpeed: number;
  readonly laneOffset: number;
  waypointIndex: number;
  lap: number;
  finished: boolean;
  finishTime: number;
  pos: Vec3;
  yaw: number;
}

export interface RaceFinishResult {
  readonly rank: number;
  readonly prize: number;
  readonly message: string;
}

export interface RaceSystem {
  readonly isActive: () => boolean;
  readonly getStartGridPosition: () => { position: Vec3; yaw: number };
  readonly startRace: () => void;
  readonly cancelRace: () => void;
  readonly update: (
    playerPos: Vec3,
    dt: number,
    onBeep: () => void,
    onGo: () => void,
  ) => RaceFinishResult | null;
  readonly getHudInfo: (playerPos: Vec3) => RaceHudInfo | null;
  readonly isNearEntry: (pos: Vec3) => boolean;
  readonly canPlayerMove: () => boolean;
}

function buildTrackWaypoints(): Vec3[] {
  const cx = RACE_CONFIG.center.x;
  const cz = RACE_CONFIG.center.z;
  const rx = RACE_CONFIG.halfWidthX;
  const rz = RACE_CONFIG.halfLengthZ;
  const pts: Vec3[] = [];
  const segments = 24;
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(a) * rx,
      y: 0,
      z: cz - Math.sin(a) * rz,
    });
  }
  return pts;
}

export function createRaceSystem(scene: THREE.Scene, physics: PhysicsContext): RaceSystem {
  const waypoints = buildTrackWaypoints();
  buildRaceCircuitVisuals(scene, physics, waypoints);

  const aiSpecs = [
    { name: 'Kai', color: 0xde3b3b, baseSpeed: 23.5, laneOffset: -2.6 },
    { name: 'Zara', color: 0x20a4b8, baseSpeed: 25.0, laneOffset: 0.0 },
    { name: 'Ben', color: 0x7c48c9, baseSpeed: 22.0, laneOffset: 2.6 },
  ] as const;

  const racers: AiRacer[] = aiSpecs.map((spec) => {
    const mesh = buildAiRaceCarMesh(spec.color);
    mesh.visible = false;
    scene.add(mesh);
    return {
      name: spec.name,
      mesh,
      baseSpeed: spec.baseSpeed,
      laneOffset: spec.laneOffset,
      waypointIndex: 1,
      lap: 1,
      finished: false,
      finishTime: 0,
      pos: { x: 0, y: 0, z: 0 },
      yaw: Math.PI,
    };
  });

  let active = false;
  let phase: 'countdown' | 'racing' = 'countdown';
  let countdownSec = 3;
  let lastBeepInt = 4;
  let raceElapsed = 0;

  let playerLap = 1;
  let playerWaypoint = 1;

  function getStartGridPosition(): { position: Vec3; yaw: number } {
    const wp0 = waypoints[0];
    if (wp0 === undefined) {
      throw new Error('Race waypoints empty');
    }
    return {
      position: { x: wp0.x - 2.6, y: 0, z: wp0.z + 5 },
      yaw: Math.PI,
    };
  }

  function startRace(): void {
    const wp0 = waypoints[0];
    const wp1 = waypoints[1];
    if (wp0 === undefined || wp1 === undefined) {
      throw new Error('Race circuit requires at least 2 waypoints');
    }
    active = true;
    phase = 'countdown';
    countdownSec = 3.2;
    lastBeepInt = 4;
    raceElapsed = 0;
    playerLap = 1;
    playerWaypoint = 1;

    for (let i = 0; i < racers.length; i += 1) {
      const r = racers[i];
      if (r === undefined) continue;
      r.waypointIndex = 1;
      r.lap = 1;
      r.finished = false;
      r.finishTime = 0;
      r.pos = { x: wp0.x + r.laneOffset, y: 0, z: wp0.z + (i === 1 ? -1 : 3.5) };
      r.yaw = Math.atan2(wp1.x - wp0.x, wp1.z - wp0.z);
      r.mesh.position.set(r.pos.x, 0, r.pos.z);
      r.mesh.rotation.y = r.yaw;
      r.mesh.visible = true;
    }
  }

  function cancelRace(): void {
    active = false;
    for (const r of racers) {
      r.mesh.visible = false;
    }
  }

  function progressScore(lap: number, wpIndex: number, pos: Vec3): number {
    const nextWp = waypoints[wpIndex % waypoints.length];
    const dist = nextWp === undefined ? 0 : Math.hypot(nextWp.x - pos.x, nextWp.z - pos.z);
    return lap * 10000 + wpIndex * 100 - dist * 0.5;
  }

  function update(
    playerPos: Vec3,
    dt: number,
    onBeep: () => void,
    onGo: () => void,
  ): RaceFinishResult | null {
    if (!active) {
      return null;
    }

    if (phase === 'countdown') {
      countdownSec -= dt;
      const ceilSec = Math.ceil(countdownSec);
      if (ceilSec >= 1 && ceilSec <= 3 && ceilSec < lastBeepInt) {
        lastBeepInt = ceilSec;
        onBeep();
      }
      if (countdownSec <= 0) {
        phase = 'racing';
        onGo();
      }
      return null;
    }

    raceElapsed += dt;

    // Update AI NPC racers
    for (const r of racers) {
      if (r.finished) continue;
      const wp = waypoints[r.waypointIndex];
      if (wp === undefined) continue;
      const dx = wp.x - r.pos.x;
      const dz = wp.z - r.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 6.5) {
        r.waypointIndex = (r.waypointIndex + 1) % waypoints.length;
        if (r.waypointIndex === 0) {
          r.lap += 1;
          if (r.lap > RACE_CONFIG.totalLaps) {
            r.finished = true;
            r.finishTime = raceElapsed;
          }
        }
      } else {
        const wobble = Math.sin(raceElapsed * 1.4 + r.laneOffset) * 1.8;
        const step = Math.min(dist, (r.baseSpeed + wobble) * dt);
        r.yaw = Math.atan2(dx, dz);
        r.pos = {
          x: r.pos.x + (dx / dist) * step,
          y: 0,
          z: r.pos.z + (dz / dist) * step,
        };
      }
      r.mesh.position.set(r.pos.x, 0, r.pos.z);
      r.mesh.rotation.y = r.yaw;
    }

    // Check player waypoint progress (generous radius so corners feel smooth)
    const targetWp = waypoints[playerWaypoint];
    if (targetWp !== undefined) {
      const dist = Math.hypot(targetWp.x - playerPos.x, targetWp.z - playerPos.z);
      if (dist <= 16) {
        playerWaypoint = (playerWaypoint + 1) % waypoints.length;
        if (playerWaypoint === 0) {
          playerLap += 1;
          if (playerLap > RACE_CONFIG.totalLaps) {
            const rank = computePlayerRank(playerPos);
            const prize = RACE_CONFIG.prizes[rank - 1] ?? 0;
            cancelRace();
            return {
              rank,
              prize,
              message:
                rank === 1
                  ? `1st Place! You won the Valley Grand Prix and earned +$${prize}!`
                  : `Finished #${rank} of 4! Earned +$${prize}.`,
            };
          }
        }
      }
    }

    return null;
  }

  function computePlayerRank(playerPos: Vec3): number {
    const myScore = progressScore(playerLap, playerWaypoint, playerPos);
    let rank = 1;
    for (const r of racers) {
      if (r.finished || progressScore(r.lap, r.waypointIndex, r.pos) > myScore) {
        rank += 1;
      }
    }
    return rank;
  }

  function getHudInfo(playerPos: Vec3): RaceHudInfo | null {
    if (!active) {
      return null;
    }
    return {
      phase,
      countdownSec: Math.max(0, Math.ceil(countdownSec)),
      lap: Math.min(playerLap, RACE_CONFIG.totalLaps),
      totalLaps: RACE_CONFIG.totalLaps,
      position: computePlayerRank(playerPos),
      totalRacers: racers.length + 1,
    };
  }

  return {
    isActive: () => active,
    getStartGridPosition,
    startRace,
    cancelRace,
    update,
    getHudInfo,
    isNearEntry: (pos: Vec3) =>
      Math.hypot(pos.x - RACE_CONFIG.entryPosition.x, pos.z - RACE_CONFIG.entryPosition.z) <=
      RACE_CONFIG.entryRadius,
    canPlayerMove: () => !active || phase === 'racing',
  };
}

function buildAiRaceCarMesh(color: number): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.65 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 4.15), bodyMat);
  body.position.y = 0.62;
  body.castShadow = true;
  group.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.58, 1.85), darkMat);
  cabin.position.set(0, 1.15, -0.15);
  group.add(cabin);

  // NPC driver helmet visible through open cockpit tint
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), helmetMat);
  helmet.position.set(0, 1.48, -0.1);
  group.add(helmet);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.1, 0.42), darkMat);
  wing.position.set(0, 1.24, -1.9);
  group.add(wing);

  for (const [wx, wz] of [
    [-0.95, 1.32],
    [0.95, 1.32],
    [-0.95, -1.32],
    [0.95, -1.32],
  ] as const) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.35, wz);
    group.add(wheel);
  }
  return group;
}

function buildRaceCircuitVisuals(
  scene: THREE.Scene,
  physics: PhysicsContext,
  waypoints: readonly Vec3[],
): void {
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.9 });
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xc93832, roughness: 0.78 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.78 });
  const standMat = new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.85 });

  // Build oval segments between consecutive waypoints
  for (let i = 0; i < waypoints.length; i += 1) {
    const a = waypoints[i];
    const b = waypoints[(i + 1) % waypoints.length];
    if (a === undefined || b === undefined) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) + 4.8;
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const yaw = Math.atan2(dx, dz);

    const seg = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.04, len), asphaltMat);
    seg.position.set(midX, 0.02, midZ);
    seg.rotation.y = yaw;
    seg.receiveShadow = true;
    scene.add(seg);

    // Alternating rumble curb blocks
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(15.0, 0.06, len * 0.5),
      i % 2 === 0 ? curbRed : curbWhite,
    );
    curb.position.set(midX, 0.015, midZ);
    curb.rotation.y = yaw;
    scene.add(curb);
  }

  // Connector road from East Bridge (x=158, z=0) straight to the paddock
  const conn = new THREE.Mesh(new THREE.BoxGeometry(58, 0.03, 9), asphaltMat);
  conn.position.set(187, 0.02, 0);
  conn.receiveShadow = true;
  scene.add(conn);

  // Checkered start/finish gantry arch at waypoint 0
  const wp0 = waypoints[0];
  if (wp0 !== undefined) {
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b4147, roughness: 0.7 });
    for (const sx of [-7.5, 7.5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.2, 0.9), pillarMat);
      pillar.position.set(wp0.x + sx, 3.6, wp0.z);
      pillar.castShadow = true;
      scene.add(pillar);
      addFixedBoxCollider(
        physics,
        { x: 0.9, y: 7.2, z: 0.9 },
        { x: wp0.x + sx, y: 3.6, z: wp0.z },
        { x: 0, y: 0, z: 0, w: 1 },
      );
    }

    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 128;
    const ctx = bannerCanvas.getContext('2d');
    if (ctx !== null) {
      ctx.fillStyle = '#1b222a';
      ctx.fillRect(0, 0, 512, 128);
      for (let col = 0; col < 16; col += 1) {
        ctx.fillStyle = col % 2 === 0 ? '#f8f5ec' : '#1b222a';
        ctx.fillRect(col * 32, 0, 32, 24);
        ctx.fillStyle = col % 2 === 1 ? '#f8f5ec' : '#1b222a';
        ctx.fillRect(col * 32, 104, 32, 24);
      }
      ctx.fillStyle = '#f8f5ec';
      ctx.font = 'bold 46px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VALLEY GRAND PRIX', 256, 65, 470);
    }
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(16.2, 2.2, 1.0),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6 }),
    );
    arch.position.set(wp0.x, 6.4, wp0.z);
    scene.add(arch);
  }

  // Spectator grandstand on the East side of the circuit
  const stand = new THREE.Mesh(new THREE.BoxGeometry(8, 5.5, 42), standMat);
  stand.position.set(RACE_CONFIG.center.x + 52, 2.75, 0);
  stand.castShadow = true;
  scene.add(stand);
  addFixedBoxCollider(
    physics,
    { x: 8, y: 5.5, z: 42 },
    { x: RACE_CONFIG.center.x + 52, y: 2.75, z: 0 },
    { x: 0, y: 0, z: 0, w: 1 },
  );

  // Race Entry Kiosk & beacon ring ($30 entry)
  const { x: ex, z: ez } = RACE_CONFIG.entryPosition;
  const booth = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 3.0, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xc93832, roughness: 0.65 }),
  );
  booth.position.set(ex - 4, 1.5, ez);
  booth.castShadow = true;
  scene.add(booth);
  addFixedBoxCollider(physics, { x: 3.2, y: 3.0, z: 3.2 }, { x: ex - 4, y: 1.5, z: ez }, { x: 0, y: 0, z: 0, w: 1 });

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sctx = signCanvas.getContext('2d');
  if (sctx !== null) {
    sctx.fillStyle = '#99221c';
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#f8f3e8';
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = '#f8f3e8';
    sctx.font = 'bold 42px system-ui, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('RACE $30 · WIN $120', 256, 65, 456);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.3, 0.2),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }),
  );
  sign.position.set(ex - 4, 3.9, ez);
  sign.rotation.y = -Math.PI / 2;
  scene.add(sign);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.8, 3.4, 36),
    new THREE.MeshBasicMaterial({ color: 0xe6453a, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(ex, 0.08, ez);
  scene.add(ring);
}

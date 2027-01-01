import * as THREE from 'three';
import { addFixedBoxCollider, type PhysicsContext } from '../physics/physicsWorld';
import type { CelebrationKind, FootballHudInfo, Vec3 } from '../types/state';
import { animateHumanoidWalk, buildHumanoidMesh, type HumanoidRig } from '../world/characterMesh';

export const STADIUM_CONFIG = {
  center: { x: -242, y: 0, z: 0 } satisfies Vec3,
  pitchLengthX: 60,
  pitchWidthZ: 40,
  goalWidthZ: 10,
  goalHeightY: 3.4,
  matchDurationSec: 120,
  winReward: 75,
  drawReward: 25,
  entryPosition: { x: -194, y: 0, z: 0 } satisfies Vec3,
  entryRadius: 7.5,
} as const;

interface PitchNpc {
  readonly name: string;
  readonly team: 'player' | 'npc';
  readonly role: 'striker' | 'keeper';
  readonly homePos: Vec3;
  readonly rig: HumanoidRig;
  pos: Vec3;
  yaw: number;
  walkCycle: number;
  kickCooldown: number;
}

export interface FootballEvent {
  readonly kicked: boolean;
  readonly goalScored: 'player' | 'npc' | null;
  readonly matchEnded: { readonly message: string; readonly reward: number; readonly won: boolean } | null;
}

export interface FootballSystem {
  readonly isActive: () => boolean;
  readonly isInsideStadium: (pos: Vec3) => boolean;
  readonly isNearEntry: (pos: Vec3) => boolean;
  readonly startMatch: () => void;
  readonly endMatch: () => void;
  readonly kickBall: (playerPos: Vec3, cameraYaw: number) => boolean;
  readonly update: (playerPos: Vec3, activeCelebration: string | null, dt: number) => FootballEvent;
  readonly getHudInfo: (activeCelebration: string | null) => FootballHudInfo | null;
  readonly getSuggestedCelebration: () => CelebrationKind;
}

export function createFootballSystem(scene: THREE.Scene, physics: PhysicsContext): FootballSystem {
  const cx = STADIUM_CONFIG.center.x;
  const cz = STADIUM_CONFIG.center.z;
  const halfX = STADIUM_CONFIG.pitchLengthX / 2;
  const halfZ = STADIUM_CONFIG.pitchWidthZ / 2;

  buildStadiumVisuals(scene, physics, cx, cz, halfX, halfZ);

  // Football sphere with crisp white & black pentagon texture
  const ballRadius = 0.36;
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(ballRadius, 18, 14),
    new THREE.MeshStandardMaterial({ map: createSoccerBallTexture(), roughness: 0.45 }),
  );
  ballMesh.position.set(cx, ballRadius, cz);
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  let ballPos = { x: cx, y: ballRadius, z: cz };
  let ballVel = { x: 0, y: 0, z: 0 };

  const npcs: PitchNpc[] = [
    createPitchNpc(scene, 'Alex', 'player', 'striker', { x: cx + 12, y: 0, z: cz - 6 }, 0xc25532),
    createPitchNpc(scene, 'Leo', 'npc', 'striker', { x: cx - 12, y: 0, z: cz + 6 }, 0x2665a8),
    createPitchNpc(scene, 'Sam', 'npc', 'keeper', { x: cx - halfX + 3, y: 0, z: cz }, 0xf0c22e),
  ];

  let active = false;
  let playerScore = 0;
  let npcScore = 0;
  let timeRemaining = STADIUM_CONFIG.matchDurationSec;
  let resetTimer = 0;
  let nextCelebIdx = 0;
  const celebCycle: readonly CelebrationKind[] = ['siuuu', 'knee-slide', 'griddy', 'airplane'];

  function resetKickoff(): void {
    ballPos = { x: cx, y: ballRadius, z: cz };
    ballVel = { x: 0, y: 0, z: 0 };
    ballMesh.position.set(ballPos.x, ballPos.y, ballPos.z);
    for (const npc of npcs) {
      npc.pos = { x: npc.homePos.x, y: 0, z: npc.homePos.z };
      npc.rig.group.position.set(npc.pos.x, 0, npc.pos.z);
      npc.kickCooldown = 0.6;
    }
  }

  function startMatch(): void {
    active = true;
    playerScore = 0;
    npcScore = 0;
    timeRemaining = STADIUM_CONFIG.matchDurationSec;
    resetTimer = 0;
    resetKickoff();
  }

  function endMatch(): void {
    active = false;
    resetKickoff();
  }

  function kickBall(playerPos: Vec3, cameraYaw: number): boolean {
    const dist = Math.hypot(playerPos.x - ballPos.x, playerPos.z - ballPos.z);
    if (dist > 2.6) {
      return false;
    }
    const dirX = -Math.sin(cameraYaw);
    const dirZ = -Math.cos(cameraYaw);
    ballVel.x = dirX * 22;
    ballVel.z = dirZ * 22;
    ballVel.y = 5.4;
    return true;
  }

  function isInsideStadium(pos: Vec3): boolean {
    return (
      Math.abs(pos.x - cx) <= halfX + 6 &&
      Math.abs(pos.z - cz) <= halfZ + 6
    );
  }

  function update(playerPos: Vec3, _activeCelebration: string | null, dt: number): FootballEvent {
    let kicked = false;
    let goalScored: 'player' | 'npc' | null = null;

    if (resetTimer > 0) {
      resetTimer -= dt;
      if (resetTimer <= 0) {
        resetKickoff();
      }
      return { kicked: false, goalScored: null, matchEnded: null };
    }

    if (active) {
      timeRemaining -= dt;
      if (timeRemaining <= 0) {
        active = false;
        const won = playerScore > npcScore;
        const draw = playerScore === npcScore;
        const reward = won
          ? STADIUM_CONFIG.winReward
          : draw
            ? STADIUM_CONFIG.drawReward
            : 0;
        const msg = won
          ? `Full Time! You beat the NPCs ${playerScore}–${npcScore} (+$${reward})!`
          : draw
            ? `Full Time! Draw ${playerScore}–${npcScore} (+$${reward}).`
            : `Full Time! NPCs won ${npcScore}–${playerScore}. Try again!`;
        resetKickoff();
        return { kicked: false, goalScored: null, matchEnded: { message: msg, reward, won } };
      }
    }

    // Player dribbling touch
    const pdx = ballPos.x - playerPos.x;
    const pdz = ballPos.z - playerPos.z;
    const pDist = Math.hypot(pdx, pdz);
    if (pDist < 1.25 && pDist > 0.01 && ballPos.y < 1.4) {
      const push = 9.5;
      ballVel.x = (pdx / pDist) * push;
      ballVel.z = (pdz / pDist) * push;
      ballVel.y = Math.max(ballVel.y, 1.0);
    }

    // NPC AI teammates & opponents
    for (const npc of npcs) {
      npc.kickCooldown = Math.max(0, npc.kickCooldown - dt);
      let targetX = npc.homePos.x;
      let targetZ = npc.homePos.z;
      let moveSpeed = 5.4;

      if (active) {
        if (npc.role === 'keeper') {
          targetX = cx - halfX + 2.8;
          targetZ = THREE.MathUtils.clamp(ballPos.z, cz - STADIUM_CONFIG.goalWidthZ / 2, cz + STADIUM_CONFIG.goalWidthZ / 2);
          moveSpeed = 6.2;
        } else {
          targetX = ballPos.x;
          targetZ = ballPos.z;
          moveSpeed = npc.team === 'npc' ? 5.6 : 5.1;
        }
      }

      const dx = targetX - npc.pos.x;
      const dz = targetZ - npc.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.65) {
        const step = Math.min(d, moveSpeed * dt);
        npc.pos = {
          x: npc.pos.x + (dx / d) * step,
          y: 0,
          z: npc.pos.z + (dz / d) * step,
        };
        npc.yaw = Math.atan2(dx, dz);
        npc.walkCycle += dt * 8.5;
        animateHumanoidWalk(npc.rig, npc.walkCycle, 0.9);
      } else {
        animateHumanoidWalk(npc.rig, 0, 0);
      }
      npc.rig.group.position.set(npc.pos.x, 0, npc.pos.z);
      npc.rig.group.rotation.y = npc.yaw;

      // NPC kick when close to ball
      if (active && npc.kickCooldown <= 0) {
        const bDist = Math.hypot(ballPos.x - npc.pos.x, ballPos.z - npc.pos.z);
        if (bDist < 1.5 && ballPos.y < 1.5) {
          // Player teammate shoots toward West goal (-X); NPC team shoots toward East goal (+X)
          const goalX = npc.team === 'player' ? cx - halfX : cx + halfX;
          const gx = goalX - ballPos.x;
          const gz = cz + (Math.random() - 0.5) * 6 - ballPos.z;
          const gLen = Math.hypot(gx, gz) || 1;
          const shotSpeed = npc.role === 'keeper' ? 18 : 15;
          ballVel.x = (gx / gLen) * shotSpeed;
          ballVel.z = (gz / gLen) * shotSpeed;
          ballVel.y = 3.2;
          npc.kickCooldown = 1.2;
          kicked = true;
        }
      }
    }

    // Ball physics integration
    ballVel.y -= 18 * dt;
    ballPos.x += ballVel.x * dt;
    ballPos.y += ballVel.y * dt;
    ballPos.z += ballVel.z * dt;

    if (ballPos.y < ballRadius) {
      ballPos.y = ballRadius;
      if (Math.abs(ballVel.y) > 1.2) {
        ballVel.y = -ballVel.y * 0.52;
      } else {
        ballVel.y = 0;
      }
      const friction = Math.pow(0.28, dt);
      ballVel.x *= friction;
      ballVel.z *= friction;
    }

    // Check goals (West goal -X = PLAYER SCORES; East goal +X = NPC SCORES)
    const inGoalZ = Math.abs(ballPos.z - cz) < STADIUM_CONFIG.goalWidthZ / 2 - 0.3;
    const inGoalY = ballPos.y < STADIUM_CONFIG.goalHeightY;
    if (active && inGoalZ && inGoalY && ballPos.x < cx - halfX - 0.4) {
      playerScore += 1;
      goalScored = 'player';
      resetTimer = 3.2;
      ballVel = { x: 0, y: 0, z: 0 };
    } else if (active && inGoalZ && inGoalY && ballPos.x > cx + halfX + 0.4) {
      npcScore += 1;
      goalScored = 'npc';
      resetTimer = 2.8;
      ballVel = { x: 0, y: 0, z: 0 };
    } else {
      // Bounce off pitch boundaries
      if (ballPos.x < cx - halfX + ballRadius && !inGoalZ) {
        ballPos.x = cx - halfX + ballRadius;
        ballVel.x = -ballVel.x * 0.72;
      }
      if (ballPos.x > cx + halfX - ballRadius && !inGoalZ) {
        ballPos.x = cx + halfX - ballRadius;
        ballVel.x = -ballVel.x * 0.72;
      }
      if (ballPos.z < cz - halfZ + ballRadius) {
        ballPos.z = cz - halfZ + ballRadius;
        ballVel.z = -ballVel.z * 0.72;
      }
      if (ballPos.z > cz + halfZ - ballRadius) {
        ballPos.z = cz + halfZ - ballRadius;
        ballVel.z = -ballVel.z * 0.72;
      }
    }

    ballMesh.position.set(ballPos.x, ballPos.y, ballPos.z);
    ballMesh.rotation.z -= ballVel.x * dt * 1.4;
    ballMesh.rotation.x += ballVel.z * dt * 1.4;

    return { kicked, goalScored, matchEnded: null };
  }

  function getSuggestedCelebration(): CelebrationKind {
    const c = celebCycle[nextCelebIdx];
    nextCelebIdx = (nextCelebIdx + 1) % celebCycle.length;
    return c ?? 'siuuu';
  }

  return {
    isActive: () => active,
    isInsideStadium,
    isNearEntry: (pos: Vec3) =>
      Math.hypot(pos.x - STADIUM_CONFIG.entryPosition.x, pos.z - STADIUM_CONFIG.entryPosition.z) <=
      STADIUM_CONFIG.entryRadius,
    startMatch,
    endMatch,
    kickBall,
    update,
    getHudInfo: (activeCelebration: string | null) =>
      active
        ? {
            playerScore,
            npcScore,
            timeRemainingSec: Math.max(0, Math.ceil(timeRemaining)),
            activeCelebration,
          }
        : null,
    getSuggestedCelebration,
  };
}

function createPitchNpc(
  scene: THREE.Scene,
  name: string,
  team: 'player' | 'npc',
  role: 'striker' | 'keeper',
  homePos: Vec3,
  topColor: number,
): PitchNpc {
  const rig = buildHumanoidMesh(`football-${name}`, {
    gender: name === 'Alex' ? 'female' : 'male',
    skinColor: 0xe0b692,
    hairColor: 0x2b1e16,
    topColor,
    accentColor: 0xf6f4ee,
    pantsColor: 0x222831,
    bootColor: 0x1a1a1a,
    hatColor: null,
    showCourierGear: false,
  });
  rig.group.position.set(homePos.x, 0, homePos.z);
  scene.add(rig.group);
  return {
    name,
    team,
    role,
    homePos,
    rig,
    pos: { x: homePos.x, y: 0, z: homePos.z },
    yaw: team === 'player' ? -Math.PI / 2 : Math.PI / 2,
    walkCycle: 0,
    kickCooldown: 0,
  };
}

function createSoccerBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    ctx.fillStyle = '#f8f8f6';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1f2328';
    for (let x = 24; x < 256; x += 64) {
      for (let y = 24; y < 128; y += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStadiumVisuals(
  scene: THREE.Scene,
  physics: PhysicsContext,
  cx: number,
  cz: number,
  halfX: number,
  halfZ: number,
): void {
  const turfA = new THREE.MeshStandardMaterial({ color: 0x2f8e48, roughness: 0.9 });
  const turfB = new THREE.MeshStandardMaterial({ color: 0x389c52, roughness: 0.9 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf6f6f0 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.35, metalness: 0.4 });
  const netMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.85 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x454a50, roughness: 0.92 });

  // Approach path from West Bridge (x=-158, z=0) straight to Stadium Gate
  const path = new THREE.Mesh(new THREE.BoxGeometry(58, 0.03, 9), roadMat);
  path.position.set(-184, 0.02, 0);
  path.receiveShadow = true;
  scene.add(path);

  // Striped pitch turf
  const stripes = 10;
  const stripeW = STADIUM_CONFIG.pitchLengthX / stripes;
  for (let i = 0; i < stripes; i += 1) {
    const sx = cx - halfX + stripeW * (i + 0.5);
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(stripeW, 0.04, STADIUM_CONFIG.pitchWidthZ),
      i % 2 === 0 ? turfA : turfB,
    );
    tile.position.set(sx, 0.02, cz);
    tile.receiveShadow = true;
    scene.add(tile);
  }

  // White pitch markings (outer border, halfway line, center circle)
  const addLine = (x: number, z: number, w: number, d: number): void => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.015, d), lineMat);
    l.position.set(x, 0.048, z);
    scene.add(l);
  };
  addLine(cx, cz - halfZ, STADIUM_CONFIG.pitchLengthX, 0.35);
  addLine(cx, cz + halfZ, STADIUM_CONFIG.pitchLengthX, 0.35);
  addLine(cx - halfX, cz, 0.35, STADIUM_CONFIG.pitchWidthZ);
  addLine(cx + halfX, cz, 0.35, STADIUM_CONFIG.pitchWidthZ);
  addLine(cx, cz, 0.35, STADIUM_CONFIG.pitchWidthZ);

  const circle = new THREE.Mesh(new THREE.RingGeometry(5.6, 5.95, 36), lineMat);
  circle.rotation.x = -Math.PI / 2;
  circle.position.set(cx, 0.052, cz);
  scene.add(circle);

  // Two full 3D goals with crossbars & nets
  for (const side of [-1, 1]) {
    const gx = cx + side * halfX;
    const gw = STADIUM_CONFIG.goalWidthZ;
    const gh = STADIUM_CONFIG.goalHeightY;
    const backX = gx + side * 2.6;

    for (const gzSide of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, gh, 10), postMat);
      post.position.set(gx, gh / 2, cz + gzSide * (gw / 2));
      scene.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, gw, 10), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, gh, cz);
    scene.add(bar);

    const net = new THREE.Mesh(new THREE.BoxGeometry(2.6, gh, gw), netMat);
    net.position.set((gx + backX) / 2, gh / 2, cz);
    scene.add(net);
  }

  // Grandstands on North & South sides
  for (const side of [-1, 1]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(66, 6.2, 7.5), concreteMat);
    stand.position.set(cx, 3.1, cz + side * (halfZ + 7.5));
    stand.castShadow = true;
    scene.add(stand);
    addFixedBoxCollider(
      physics,
      { x: 66, y: 6.2, z: 7.5 },
      { x: cx, y: 3.1, z: cz + side * (halfZ + 7.5) },
      { x: 0, y: 0, z: 0, w: 1 },
    );

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(68, 0.6, 8.8),
      new THREE.MeshStandardMaterial({ color: 0x26547c, roughness: 0.65 }),
    );
    awning.position.set(cx, 6.8, cz + side * (halfZ + 7.5));
    scene.add(awning);
  }

  // 4 Floodlight towers
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.6 });
  const floodMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = cx + sx * (halfX + 6);
      const lz = cz + sz * (halfZ + 6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 16, 10), poleMat);
      pole.position.set(lx, 8, lz);
      scene.add(pole);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.6), floodMat);
      bank.position.set(lx, 16, lz);
      bank.lookAt(cx, 0, cz);
      scene.add(bank);
    }
  }

  // Stadium Entry Sign & Ring
  const { x: ex, z: ez } = STADIUM_CONFIG.entryPosition;
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sctx = signCanvas.getContext('2d');
  if (sctx !== null) {
    sctx.fillStyle = '#1f4e73';
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#f8f5ec';
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 496, 112);
    sctx.fillStyle = '#f8f5ec';
    sctx.font = 'bold 46px system-ui, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('VALLEY STADIUM', 256, 65, 460);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.5, 0.25),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }),
  );
  sign.position.set(ex - 4, 4.4, ez);
  sign.rotation.y = Math.PI / 2;
  scene.add(sign);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.2, 36),
    new THREE.MeshBasicMaterial({ color: 0x35b368, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(ex, 0.08, ez);
  scene.add(ring);
}

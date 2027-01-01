import type {
  AtmosphereMode,
  InteractPrompt,
  MissionHudInfo,
  PlayMode,
  Vec3,
  VehicleSpec,
} from '../types/state';
import { checkCargoCapacity, getRequiredVehicleLabel } from '../vehicle/cargoCapacity';
import { CARGO_LABELS, type CargoKind } from '../world/cargoShapes';
import { MISSIONS_DATA } from './missionsData';
import type { ActionTrigger, MissionDefinition, MissionObjective } from './objectiveTypes';

export interface MissionStepEvents {
  readonly completedMission: MissionDefinition | null;
  readonly failedMission: { readonly mission: MissionDefinition; readonly reason: string } | null;
  readonly stageAdvanced: boolean;
  readonly collectedItem: boolean;
  readonly gameComplete: boolean;
}

export interface MissionVisualOutput {
  readonly targetPos: Vec3 | null;
  readonly showCollectProp: boolean;
  readonly cargoKind: CargoKind;
  readonly beaconColor: number;
  readonly aiPos: Vec3 | null;
  readonly aiYaw: number;
  readonly aiColor: number;
  readonly atmosphere: AtmosphereMode;
}

export interface MissionRunner {
  readonly getAllMissions: () => readonly MissionDefinition[];
  readonly getCompletedIds: () => ReadonlySet<number>;
  readonly setCompletedIds: (ids: readonly number[]) => void;
  readonly getNextUnlockedId: () => number;
  readonly getActiveMission: () => MissionDefinition | null;
  readonly isCarryingParcel: () => boolean;
  readonly getCarriedCargoKind: () => CargoKind | null;
  readonly startMission: (missionId: number) => MissionDefinition;
  readonly cancelMission: () => void;
  readonly failActiveMission: (reason: string) => void;
  readonly notifyAction: (action: ActionTrigger) => MissionStepEvents;
  readonly interactIfReady: (
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
  ) => MissionStepEvents | null;
  readonly getInteractPrompt: (
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
  ) => InteractPrompt | null;
  readonly update: (
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
    dt: number,
  ) => MissionStepEvents;
  readonly getHudInfo: (playerPos: Vec3, cameraYaw: number) => MissionHudInfo | null;
  readonly getVisualOutput: () => MissionVisualOutput;
}

function emptyEvents(): MissionStepEvents {
  return {
    completedMission: null,
    failedMission: null,
    stageAdvanced: false,
    collectedItem: false,
    gameComplete: false,
  };
}

function distanceXZ(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function modeMatches(required: 'any' | 'on-foot' | 'driving', current: PlayMode): boolean {
  return required === 'any' || required === current;
}

function bearingOffsetRad(from: Vec3, to: Vec3, cameraYaw: number): number {
  const worldAngle = Math.atan2(to.x - from.x, to.z - from.z);
  const forwardAngle = cameraYaw + Math.PI;
  return worldAngle - forwardAngle;
}

export function createMissionRunner(): MissionRunner {
  const completedIds = new Set<number>();
  let activeMission: MissionDefinition | null = null;
  let stageIndex = 0;
  let timeRemainingSec: number | null = null;
  let surviveElapsedSec = 0;

  let aiPos: Vec3 | null = null;
  let aiYaw = 0;
  let aiWaypointIndex = 0;
  let followLostSec = 0;
  let warningText: string | null = null;

  function getNextUnlockedId(): number {
    for (const mission of MISSIONS_DATA) {
      if (!completedIds.has(mission.id)) {
        return mission.id;
      }
    }
    return MISSIONS_DATA.length + 1;
  }

  function currentStage(): MissionObjective | null {
    if (activeMission === null) {
      return null;
    }
    const stage = activeMission.stages[stageIndex];
    if (stage === undefined) {
      throw new Error(`Invalid stageIndex ${stageIndex} for mission ${activeMission.id}`);
    }
    return stage;
  }

  function setupStage(stage: MissionObjective): void {
    surviveElapsedSec = 0;
    followLostSec = 0;
    warningText = null;
    if (stage.type === 'follow' || stage.type === 'chase') {
      const start = stage.waypoints[0];
      if (start === undefined) {
        throw new Error(`Mission AI objective requires at least 1 waypoint: ${stage.label}`);
      }
      aiPos = { x: start.x, y: 0, z: start.z };
      aiWaypointIndex = 1;
      const next = stage.waypoints[1];
      if (next !== undefined) {
        aiYaw = Math.atan2(next.x - start.x, next.z - start.z);
      }
    } else {
      aiPos = null;
    }
  }

  function startMission(missionId: number): MissionDefinition {
    const found = MISSIONS_DATA.find((m) => m.id === missionId);
    if (found === undefined) {
      throw new Error(`Unknown mission id: ${missionId}`);
    }
    const nextUnlocked = getNextUnlockedId();
    if (missionId > nextUnlocked) {
      throw new Error(`Mission ${missionId} is locked (next unlocked is ${nextUnlocked})`);
    }
    activeMission = found;
    stageIndex = 0;
    timeRemainingSec = found.timeLimitSeconds ?? null;
    const firstStage = found.stages[0];
    if (firstStage === undefined) {
      throw new Error(`Mission ${found.id} has no stages`);
    }
    setupStage(firstStage);
    return found;
  }

  function cancelMission(): void {
    activeMission = null;
    stageIndex = 0;
    timeRemainingSec = null;
    aiPos = null;
    warningText = null;
  }

  function failActiveMission(_reason: string): void {
    cancelMission();
  }

  function advanceStage(collectedItem: boolean): MissionStepEvents {
    if (activeMission === null) {
      return emptyEvents();
    }
    if (stageIndex + 1 < activeMission.stages.length) {
      stageIndex += 1;
      const next = activeMission.stages[stageIndex];
      if (next === undefined) {
        throw new Error(`Missing next stage ${stageIndex} for mission ${activeMission.id}`);
      }
      setupStage(next);
      return {
        completedMission: null,
        failedMission: null,
        stageAdvanced: true,
        collectedItem,
        gameComplete: false,
      };
    }

    const finished = activeMission;
    completedIds.add(finished.id);
    cancelMission();
    return {
      completedMission: finished,
      failedMission: null,
      stageAdvanced: false,
      collectedItem,
      gameComplete: completedIds.size >= MISSIONS_DATA.length,
    };
  }

  function notifyAction(action: ActionTrigger): MissionStepEvents {
    const stage = currentStage();
    if (stage !== null && stage.type === 'go' && stage.actionTrigger === action) {
      return advanceStage(false);
    }
    return emptyEvents();
  }

  function getInteractPrompt(
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
  ): InteractPrompt | null {
    if (activeMission === null) {
      return null;
    }
    const stage = currentStage();
    if (stage === null) {
      return null;
    }
    if (stage.type !== 'collect' && stage.type !== 'deliver') {
      return null;
    }
    if (distanceXZ(playerPos, stage.target) > stage.radius) {
      return null;
    }

    const weightCheck = checkCargoCapacity(activeMission.cargoWeightKg, mode, activeVehicle);
    if (!weightCheck.ok && weightCheck.warning !== null) {
      return { kind: 'mission-target', label: weightCheck.warning };
    }

    if (!modeMatches(stage.mode, mode)) {
      const hint = stage.mode === 'on-foot' ? 'Exit vehicle first' : 'Enter a vehicle first';
      return { kind: 'mission-target', label: `${stage.label} (${hint})` };
    }
    return {
      kind: 'mission-target',
      label: stage.label,
    };
  }

  function interactIfReady(
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
  ): MissionStepEvents | null {
    if (activeMission === null) {
      return null;
    }
    const stage = currentStage();
    if (stage === null || (stage.type !== 'collect' && stage.type !== 'deliver')) {
      return null;
    }
    if (distanceXZ(playerPos, stage.target) > stage.radius) {
      return null;
    }
    const weightCheck = checkCargoCapacity(activeMission.cargoWeightKg, mode, activeVehicle);
    if (!weightCheck.ok) {
      return null;
    }
    if (!modeMatches(stage.mode, mode)) {
      return null;
    }
    return advanceStage(stage.type === 'collect');
  }

  function moveAiAlongWaypoints(
    waypoints: readonly Vec3[],
    speedMps: number,
    dt: number,
  ): boolean {
    if (aiPos === null) {
      return false;
    }
    const wp = waypoints[aiWaypointIndex];
    if (wp === undefined) {
      return true;
    }
    const dx = wp.x - aiPos.x;
    const dz = wp.z - aiPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 1.2) {
      aiWaypointIndex += 1;
      return aiWaypointIndex >= waypoints.length;
    }
    const step = Math.min(dist, speedMps * dt);
    aiYaw = Math.atan2(dx, dz);
    aiPos = {
      x: aiPos.x + (dx / dist) * step,
      y: 0,
      z: aiPos.z + (dz / dist) * step,
    };
    return false;
  }

  function update(
    playerPos: Vec3,
    mode: PlayMode,
    activeVehicle: VehicleSpec | null,
    dt: number,
  ): MissionStepEvents {
    if (activeMission === null) {
      return emptyEvents();
    }
    const stage = currentStage();
    if (stage === null) {
      return emptyEvents();
    }

    warningText = null;

    if (timeRemainingSec !== null) {
      timeRemainingSec -= dt;
      if (timeRemainingSec <= 0) {
        const failed = activeMission;
        cancelMission();
        return {
          completedMission: null,
          failedMission: { mission: failed, reason: 'Time ran out!' },
          stageAdvanced: false,
          collectedItem: false,
          gameComplete: false,
        };
      }
    }

    if (stage.type === 'go' && stage.actionTrigger === undefined) {
      const dist = distanceXZ(playerPos, stage.target);
      if (dist <= stage.radius) {
        if (!modeMatches(stage.mode, mode)) {
          warningText =
            stage.mode === 'driving' ? 'Must be driving a vehicle!' : 'Must be on foot!';
        } else {
          return advanceStage(false);
        }
      }
      return emptyEvents();
    }

    if (stage.type === 'collect' || stage.type === 'deliver') {
      const dist = distanceXZ(playerPos, stage.target);
      if (dist <= stage.radius) {
        const weightCheck = checkCargoCapacity(activeMission.cargoWeightKg, mode, activeVehicle);
        if (!weightCheck.ok && weightCheck.warning !== null) {
          warningText = weightCheck.warning;
        } else if (!modeMatches(stage.mode, mode)) {
          warningText =
            stage.mode === 'driving' ? 'Enter a suitable vehicle!' : 'Exit vehicle (E) to complete!';
        }
      }
      return emptyEvents();
    }

    if (stage.type === 'survive') {
      const dist = distanceXZ(playerPos, stage.target);
      if (dist <= 16) {
        surviveElapsedSec += dt;
        if (surviveElapsedSec >= stage.durationSeconds) {
          return advanceStage(false);
        }
      } else {
        warningText = 'Stay near the shelter beacon!';
      }
      return emptyEvents();
    }

    if (stage.type === 'follow') {
      const reachedEnd = moveAiAlongWaypoints(stage.waypoints, stage.speedMps, dt);
      if (aiPos !== null) {
        const dist = distanceXZ(playerPos, aiPos);
        if (dist > stage.followRadius) {
          followLostSec += dt;
          warningText = `Too far! (${Math.ceil(stage.maxLostSeconds - followLostSec)}s left)`;
          if (followLostSec >= stage.maxLostSeconds) {
            const failed = activeMission;
            cancelMission();
            return {
              completedMission: null,
              failedMission: { mission: failed, reason: 'Lost the vehicle!' },
              stageAdvanced: false,
              collectedItem: false,
              gameComplete: false,
            };
          }
        } else {
          followLostSec = Math.max(0, followLostSec - dt * 2);
        }
      }
      if (reachedEnd) {
        return advanceStage(false);
      }
      return emptyEvents();
    }

    if (stage.type === 'chase') {
      const escaped = moveAiAlongWaypoints(stage.waypoints, stage.speedMps, dt);
      if (aiPos !== null && distanceXZ(playerPos, aiPos) <= stage.catchRadius) {
        return advanceStage(false);
      }
      if (escaped) {
        const failed = activeMission;
        cancelMission();
        return {
          completedMission: null,
          failedMission: { mission: failed, reason: 'Target escaped!' },
          stageAdvanced: false,
          collectedItem: false,
          gameComplete: false,
        };
      }
      return emptyEvents();
    }

    return emptyEvents();
  }

  function getActiveTargetPos(): Vec3 | null {
    const stage = currentStage();
    if (stage === null) {
      return null;
    }
    if (stage.type === 'follow' || stage.type === 'chase') {
      return aiPos;
    }
    return stage.target;
  }

  function getHudInfo(playerPos: Vec3, cameraYaw: number): MissionHudInfo | null {
    if (activeMission === null) {
      return null;
    }
    const stage = currentStage();
    if (stage === null) {
      return null;
    }
    const target = getActiveTargetPos();
    const dist = target === null ? null : Math.round(distanceXZ(playerPos, target));
    const bearingRad = target === null ? null : bearingOffsetRad(playerPos, target, cameraYaw);

    let objective = stage.label;
    if (stage.type === 'survive') {
      const left = Math.max(0, Math.ceil(stage.durationSeconds - surviveElapsedSec));
      objective = `${stage.label} (${left}s)`;
    }

    const req = getRequiredVehicleLabel(activeMission.cargoWeightKg);
    const cargoSummary = `${CARGO_LABELS[activeMission.cargoKind]} · ${activeMission.cargoWeightKg} kg · ${req}`;

    return {
      title: `M${activeMission.id}: ${activeMission.title}`,
      objective,
      tierLabel: activeMission.tier,
      cargoSummary,
      distanceMeters: dist,
      timeRemainingSec: timeRemainingSec === null ? null : Math.max(0, Math.ceil(timeRemainingSec)),
      progressText: `Stage ${stageIndex + 1}/${activeMission.stages.length}`,
      bearingRad,
      warningText,
    };
  }

  function getVisualOutput(): MissionVisualOutput {
    if (activeMission === null) {
      return {
        targetPos: null,
        showCollectProp: false,
        cargoKind: 'parcel',
        beaconColor: 0x25a5d8,
        aiPos: null,
        aiYaw: 0,
        aiColor: 0xc94d3a,
        atmosphere: 'day',
      };
    }
    const stage = currentStage();
    if (stage === null) {
      throw new Error('Unexpected null stage on active mission');
    }
    if (stage.type === 'follow' || stage.type === 'chase') {
      return {
        targetPos: null,
        showCollectProp: false,
        cargoKind: activeMission.cargoKind,
        beaconColor: stage.vehicleColor,
        aiPos,
        aiYaw,
        aiColor: stage.vehicleColor,
        atmosphere: activeMission.atmosphere,
      };
    }

    const beaconColor =
      stage.type === 'collect'
        ? 0xf0a830
        : stage.type === 'deliver'
          ? 0x2ca87e
          : stage.type === 'survive'
            ? 0xd9534f
            : 0x25a5d8;

    return {
      targetPos: stage.target,
      showCollectProp: stage.type === 'collect',
      cargoKind: activeMission.cargoKind,
      beaconColor,
      aiPos: null,
      aiYaw: 0,
      aiColor: 0xc94d3a,
      atmosphere: activeMission.atmosphere,
    };
  }

  function setCompletedIds(ids: readonly number[]): void {
    completedIds.clear();
    const validIds = new Set(MISSIONS_DATA.map((m) => m.id));
    for (const id of ids) {
      if (validIds.has(id)) {
        completedIds.add(id);
      }
    }
    cancelMission();
  }

  return {
    getAllMissions: () => MISSIONS_DATA,
    getCompletedIds: () => completedIds,
    setCompletedIds,
    getNextUnlockedId,
    getActiveMission: () => activeMission,
    isCarryingParcel: () => {
      const stage = currentStage();
      return stage !== null && stage.type === 'deliver';
    },
    getCarriedCargoKind: () => {
      const stage = currentStage();
      if (activeMission !== null && stage !== null && stage.type === 'deliver') {
        return activeMission.cargoKind;
      }
      return null;
    },
    startMission,
    cancelMission,
    failActiveMission,
    notifyAction,
    interactIfReady,
    getInteractPrompt,
    update,
    getHudInfo,
    getVisualOutput,
  };
}

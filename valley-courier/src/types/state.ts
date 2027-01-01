export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface InputSnapshot {
  readonly forward: number;
  readonly right: number;
  readonly run: boolean;
  readonly jumpPressed: boolean;
  readonly jumpHeld: boolean;
  readonly interactPressed: boolean;
  readonly hornHeld: boolean;
  readonly cameraTogglePressed: boolean;
  readonly missionBoardPressed: boolean;
  readonly muteTogglePressed: boolean;
  readonly timeTogglePressed: boolean;
  readonly celebrationPressed: CelebrationKind | null;
  readonly lookDeltaX: number;
  readonly lookDeltaY: number;
  readonly pointerLocked: boolean;
}

export type PlayerMotionState = 'Grounded' | 'Running' | 'Airborne';
export type PlayMode = 'on-foot' | 'driving';
export type CameraViewMode = 'TPP' | 'FPP';
export type AtmosphereMode = 'day' | 'night' | 'fog' | 'snow';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type CharacterGender = 'male' | 'female';
export type VehicleKind = 'pickup' | 'scooter' | 'van' | 'rally' | 'gt' | 'apex';
export type CelebrationKind = 'siuuu' | 'knee-slide' | 'griddy' | 'airplane';

export interface VehicleAudioProfile {
  readonly oscAType: OscillatorType;
  readonly oscBType: OscillatorType;
  readonly baseFreq: number;
  readonly freqSpan: number;
  readonly harmonicRatio: number;
  readonly filterBase: number;
  readonly filterSpan: number;
  readonly volumeBase: number;
  readonly hornFreqA: number;
  readonly hornFreqB: number;
  readonly hornType: OscillatorType;
  readonly hornVolume: number;
}

export interface VehicleSpec {
  readonly id: string;
  readonly kind: VehicleKind;
  readonly label: string;
  readonly spawn: Vec3;
  readonly initialYaw: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly halfLength: number;
  readonly wheelRadius: number;
  readonly maxCargoKg: number;
  readonly startingFuelLiters: number;
  readonly maxFuelLiters: number;
  readonly maxForwardSpeed: number;
  readonly maxBoostSpeed: number;
  readonly maxReverseSpeed: number;
  readonly accelRate: number;
  readonly boostAccelRate: number;
  readonly brakeRate: number;
  readonly turnRateRad: number;
  readonly fuelBurnPerMeter: number;
  readonly fuelIdleBurn: number;
  readonly cabEyeForward: number;
  readonly cabEyeHeight: number;
  readonly cameraDistance: number;
  readonly exitOffset: number;
  readonly audio: VehicleAudioProfile;
}

export interface PlayerSnapshot {
  readonly position: Vec3;
  readonly horizontalSpeed: number;
  readonly verticalSpeed: number;
  readonly grounded: boolean;
  readonly motionState: PlayerMotionState;
}

export interface EconomySnapshot {
  readonly money: number;
  readonly foodCount: number;
}

export interface VehicleFuelHud {
  readonly label: string;
  readonly liters: number;
  readonly maxLiters: number;
  readonly racingUnlimited: boolean;
}

export type InteractableKind =
  | 'vehicle'
  | 'fuel-station'
  | 'food-shop'
  | 'house-eat'
  | 'clinic'
  | 'job-pickup'
  | 'job-dropoff'
  | 'mission-target'
  | 'race-entry'
  | 'football-entry'
  | 'mall-entry'
  | 'shop-npc';

export interface InteractPrompt {
  readonly kind: InteractableKind;
  readonly label: string;
}

export interface BoxObstacleSpec {
  readonly name: string;
  readonly size: Vec3;
  readonly position: Vec3;
  readonly rotationEuler?: Vec3;
  readonly color: number;
  readonly roughness: number;
  readonly metalness?: number;
  readonly castShadow?: boolean;
}

export interface MissionHudInfo {
  readonly title: string;
  readonly objective: string;
  readonly tierLabel: string;
  readonly cargoSummary: string;
  readonly distanceMeters: number | null;
  readonly timeRemainingSec: number | null;
  readonly progressText: string;
  readonly bearingRad: number | null;
  readonly warningText: string | null;
}

export interface RaceHudInfo {
  readonly phase: 'countdown' | 'racing';
  readonly countdownSec: number;
  readonly lap: number;
  readonly totalLaps: number;
  readonly position: number;
  readonly totalRacers: number;
}

export interface FootballHudInfo {
  readonly playerScore: number;
  readonly npcScore: number;
  readonly timeRemainingSec: number;
  readonly activeCelebration: string | null;
}

export interface HudSnapshot {
  readonly mode: PlayMode;
  readonly activeVehicleLabel: string | null;
  readonly vehicleFuel: VehicleFuelHud | null;
  readonly gender: CharacterGender;
  readonly carryingBag: boolean;
  readonly cameraMode: CameraViewMode;
  readonly timeOfDay: TimeOfDay;
  readonly muted: boolean;
  readonly position: Vec3;
  readonly speedLabel: string;
  readonly stateLabel: string;
  readonly economy: EconomySnapshot;
  readonly completedCount: number;
  readonly totalMissions: number;
  readonly missionHud: MissionHudInfo | null;
  readonly raceHud: RaceHudInfo | null;
  readonly footballHud: FootballHudInfo | null;
  readonly jobStatus: string;
  readonly interactPrompt: InteractPrompt | null;
}

export const WORLD_SIZE_METERS = 920;
export const WORLD_HALF_EXTENT = WORLD_SIZE_METERS / 2;
export const GRAVITY_MPS2 = -20;
export const FIXED_TIME_STEP = 1 / 60;
export const MAX_FRAME_DELTA = 0.05;

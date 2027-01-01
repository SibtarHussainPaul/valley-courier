import type { AtmosphereMode, Vec3 } from '../types/state';
import type { CargoKind } from '../world/cargoShapes';

export type MissionTier = 'Easy' | 'Medium' | 'Hard';
export type RequiredMode = 'any' | 'on-foot' | 'driving';
export type ActionTrigger = 'buy-food' | 'buy-fuel' | 'eat-food';

export interface GoObjective {
  readonly type: 'go';
  readonly label: string;
  readonly target: Vec3;
  readonly radius: number;
  readonly mode: RequiredMode;
  readonly actionTrigger?: ActionTrigger;
}

export interface CollectObjective {
  readonly type: 'collect';
  readonly label: string;
  readonly target: Vec3;
  readonly radius: number;
  readonly mode: RequiredMode;
}

export interface DeliverObjective {
  readonly type: 'deliver';
  readonly label: string;
  readonly target: Vec3;
  readonly radius: number;
  readonly mode: RequiredMode;
}

export interface FollowObjective {
  readonly type: 'follow';
  readonly label: string;
  readonly waypoints: readonly Vec3[];
  readonly speedMps: number;
  readonly followRadius: number;
  readonly maxLostSeconds: number;
  readonly vehicleColor: number;
}

export interface ChaseObjective {
  readonly type: 'chase';
  readonly label: string;
  readonly waypoints: readonly Vec3[];
  readonly speedMps: number;
  readonly catchRadius: number;
  readonly vehicleColor: number;
}

export interface SurviveObjective {
  readonly type: 'survive';
  readonly label: string;
  readonly durationSeconds: number;
  readonly target: Vec3;
  readonly mode: RequiredMode;
}

export type MissionObjective =
  | GoObjective
  | CollectObjective
  | DeliverObjective
  | FollowObjective
  | ChaseObjective
  | SurviveObjective;

export interface MissionDefinition {
  readonly id: number;
  readonly title: string;
  readonly tier: MissionTier;
  readonly reward: number;
  readonly atmosphere: AtmosphereMode;
  readonly cargoKind: CargoKind;
  readonly cargoWeightKg: number;
  readonly timeLimitSeconds?: number;
  readonly stages: readonly MissionObjective[];
}

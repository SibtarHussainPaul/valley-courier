import type { PlayMode, VehicleSpec } from '../types/state';

export const FOOT_MAX_CARGO_KG = 15;

export function getRequiredVehicleLabel(weightKg: number): string {
  if (weightKg <= FOOT_MAX_CARGO_KG) {
    return 'Foot / Any';
  }
  if (weightKg <= 30) {
    return 'Scooter+';
  }
  if (weightKg <= 65) {
    return 'Car / Pickup / Van';
  }
  if (weightKg <= 180) {
    return 'Pickup / Van';
  }
  return 'Cargo Van ONLY';
}

export interface CargoCompatibilityResult {
  readonly ok: boolean;
  readonly warning: string | null;
}

export function checkCargoCapacity(
  weightKg: number,
  mode: PlayMode,
  vehicle: VehicleSpec | null,
): CargoCompatibilityResult {
  if (weightKg <= FOOT_MAX_CARGO_KG) {
    return { ok: true, warning: null };
  }
  if (mode === 'on-foot' || vehicle === null) {
    return {
      ok: false,
      warning: `Too heavy (${weightKg} kg) for on foot! Needs ${getRequiredVehicleLabel(weightKg)}.`,
    };
  }
  if (vehicle.maxCargoKg < weightKg) {
    return {
      ok: false,
      warning: `Too heavy (${weightKg} kg) for ${vehicle.label} (${vehicle.maxCargoKg} kg max)! Needs ${getRequiredVehicleLabel(weightKg)}.`,
    };
  }
  return { ok: true, warning: null };
}

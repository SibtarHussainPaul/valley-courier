import type { CharacterGender, TimeOfDay } from '../types/state';

const SAVE_STORAGE_KEY = 'valley_courier_save_v1';

export interface SaveData {
  readonly version: 1;
  readonly completedMissionIds: readonly number[];
  readonly money: number;
  readonly foodCount: number;
  readonly vehicleFuels: Readonly<Record<string, number>>;
  readonly gender: CharacterGender;
  readonly ownedItems: readonly string[];
  readonly timeOfDay: TimeOfDay;
}

function isValidTimeOfDay(value: unknown): value is TimeOfDay {
  return value === 'day' || value === 'sunset' || value === 'night';
}

function isValidGender(value: unknown): value is CharacterGender {
  return value === 'male' || value === 'female';
}

export function saveGame(data: SaveData): void {
  const payload: SaveData = {
    version: 1,
    completedMissionIds: [...data.completedMissionIds],
    money: Math.max(0, Math.floor(data.money)),
    foodCount: Math.max(0, Math.floor(data.foodCount)),
    vehicleFuels: { ...data.vehicleFuels },
    gender: data.gender,
    ownedItems: [...data.ownedItems],
    timeOfDay: data.timeOfDay,
  };
  window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
}

export function loadGame(): SaveData | null {
  const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
  if (raw === null) {
    return null;
  }
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (obj['version'] !== 1) {
    return null;
  }
  if (!Array.isArray(obj['completedMissionIds'])) {
    return null;
  }
  const completedMissionIds = obj['completedMissionIds'].filter(
    (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1,
  );
  const money = typeof obj['money'] === 'number' && Number.isFinite(obj['money']) && obj['money'] >= 0
    ? Math.floor(obj['money'])
    : 50;
  const foodCount =
    typeof obj['foodCount'] === 'number' && Number.isFinite(obj['foodCount']) && obj['foodCount'] >= 0
      ? Math.floor(obj['foodCount'])
      : 1;
  const gender: CharacterGender = isValidGender(obj['gender']) ? obj['gender'] : 'male';
  const timeOfDay: TimeOfDay = isValidTimeOfDay(obj['timeOfDay']) ? obj['timeOfDay'] : 'day';
  const ownedItems = Array.isArray(obj['ownedItems'])
    ? obj['ownedItems'].filter((v): v is string => typeof v === 'string')
    : [];

  const vehicleFuels: Record<string, number> = {};
  const rawFuels = obj['vehicleFuels'];
  if (typeof rawFuels === 'object' && rawFuels !== null) {
    for (const [key, val] of Object.entries(rawFuels as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        vehicleFuels[key] = val;
      }
    }
  }

  return {
    version: 1,
    completedMissionIds,
    money,
    foodCount,
    vehicleFuels,
    gender,
    ownedItems,
    timeOfDay,
  };
}

export function clearSave(): void {
  window.localStorage.removeItem(SAVE_STORAGE_KEY);
}

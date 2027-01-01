import type { Vec3 } from '../types/state';

export interface ZoneSpec {
  readonly position: Vec3;
  readonly radius: number;
  readonly label: string;
}

export interface JobStopSpec {
  readonly name: string;
  readonly position: Vec3;
  readonly radius: number;
}

export const VALLEY_SPAWN = {
  playerStart: { x: -13, y: 0.1, z: 22 } satisfies Vec3,
  houseWakePoint: { x: -17, y: 0.1, z: 22 } satisfies Vec3,
  vehicleStart: { x: -12, y: 0, z: 12 } satisfies Vec3,
  vehicleStartYaw: Math.PI, // Facing North (-Z) toward the crossroads
} as const;

export const LANDMARKS = {
  houseCenter: { x: -24, y: 0, z: 22 } satisfies Vec3,
  fuelStationCenter: { x: 26, y: 0, z: 18 } satisfies Vec3,
  foodShopCenter: { x: -26, y: 0, z: -24 } satisfies Vec3,
  clinicCenter: { x: 28, y: 0, z: -26 } satisfies Vec3,
  northVillage: { x: 0, y: 0, z: -168 } satisfies Vec3,
  southBridge: { x: 0, y: 0, z: 168 } satisfies Vec3,
  westSchool: { x: -168, y: 0, z: -50 } satisfies Vec3,
  swFarm: { x: -168, y: 0, z: 80 } satisfies Vec3,
  eastMill: { x: 168, y: 0, z: -60 } satisfies Vec3,
  seLookout: { x: 168, y: 0, z: 85 } satisfies Vec3,
} as const;

export const POINTS = {
  housePorch: { x: -17.5, y: 0, z: 22 } satisfies Vec3,
  houseDriveway: { x: -12, y: 0, z: 16 } satisfies Vec3,
  fuelLane: { x: 18, y: 0, z: 18 } satisfies Vec3,
  foodDoor: { x: -18.5, y: 0, z: -21 } satisfies Vec3,
  clinicBay: { x: 19.5, y: 0, z: -20 } satisfies Vec3,
  crossroads: { x: 0, y: 0, z: 0 } satisfies Vec3,
  northGate: { x: 0, y: 0, z: -140 } satisfies Vec3,
  southBridgeRoad: { x: 0, y: 0, z: 140 } satisfies Vec3,
  nwCorner: { x: -140, y: 0, z: -140 } satisfies Vec3,
  neCorner: { x: 140, y: 0, z: -140 } satisfies Vec3,
  swCorner: { x: -140, y: 0, z: 140 } satisfies Vec3,
  seCorner: { x: 140, y: 0, z: 140 } satisfies Vec3,
  westSchoolStop: { x: -140, y: 0, z: -50 } satisfies Vec3,
  swFarmStop: { x: -140, y: 0, z: 80 } satisfies Vec3,
  eastMillStop: { x: 140, y: 0, z: -60 } satisfies Vec3,
  seLookoutStop: { x: 140, y: 0, z: 85 } satisfies Vec3,
  westCross: { x: -75, y: 0, z: 0 } satisfies Vec3,
  eastCross: { x: 75, y: 0, z: 0 } satisfies Vec3,
  northMid: { x: 0, y: 0, z: -75 } satisfies Vec3,
  southMid: { x: 0, y: 0, z: 75 } satisfies Vec3,
  meadowWest: { x: -62, y: 0, z: 45 } satisfies Vec3,
  meadowEast: { x: 64, y: 0, z: -48 } satisfies Vec3,
  pineNorth: { x: -55, y: 0, z: -72 } satisfies Vec3,
  ridgeSouth: { x: 58, y: 0, z: 76 } satisfies Vec3,
  orchardNW: { x: -92, y: 0, z: -92 } satisfies Vec3,
  cliffNE: { x: 95, y: 0, z: -92 } satisfies Vec3,
  floodSW: { x: -92, y: 0, z: 95 } satisfies Vec3,
  creekSE: { x: 96, y: 0, z: 95 } satisfies Vec3,
  mallEntrance: { x: 0, y: 0, z: 226 } satisfies Vec3,
  shopBakery: { x: -56, y: 0, z: 206 } satisfies Vec3,
  shopPharmacy: { x: -43, y: 0, z: 206 } satisfies Vec3,
  shopToys: { x: -30, y: 0, z: 206 } satisfies Vec3,
  shopBooks: { x: -17, y: 0, z: 206 } satisfies Vec3,
  shopCafe: { x: 17, y: 0, z: 206 } satisfies Vec3,
  shopFlowers: { x: 30, y: 0, z: 206 } satisfies Vec3,
  shopTech: { x: 43, y: 0, z: 206 } satisfies Vec3,
  shopSports: { x: 56, y: 0, z: 206 } satisfies Vec3,
  shopHardware: { x: -70, y: 0, z: 230 } satisfies Vec3,
  shopBike: { x: -57, y: 0, z: 230 } satisfies Vec3,
  shopClothing: { x: -44, y: 0, z: 230 } satisfies Vec3,
  shopIceCream: { x: -31, y: 0, z: 230 } satisfies Vec3,
  shopJewelry: { x: 31, y: 0, z: 230 } satisfies Vec3,
  shopPet: { x: 44, y: 0, z: 230 } satisfies Vec3,
  shopMusic: { x: 57, y: 0, z: 230 } satisfies Vec3,
} as const;

export const INTERACT_ZONES = {
  houseEat: {
    position: { x: -18, y: 0, z: 22 },
    radius: 4.5,
    label: 'Eat Food at Home',
  } satisfies ZoneSpec,
  fuelStation: {
    position: { x: 18, y: 0, z: 18 },
    radius: 7.0,
    label: 'Fuel Station',
  } satisfies ZoneSpec,
  foodShop: {
    position: { x: -18.5, y: 0, z: -21 },
    radius: 4.8,
    label: 'Food Shop',
  } satisfies ZoneSpec,
  clinic: {
    position: { x: 19.5, y: 0, z: -22 },
    radius: 5.0,
    label: 'Valley Clinic',
  } satisfies ZoneSpec,
  quickJobPickup: {
    position: { x: -16, y: 0, z: -14.5 },
    radius: 4.2,
    label: 'Quick Delivery Post',
  } satisfies ZoneSpec,
} as const;

export const QUICK_JOB_DESTINATIONS: readonly JobStopSpec[] = [
  { name: 'Clinic Bay', position: { x: 17.5, y: 0, z: -16.5 }, radius: 4.5 },
  { name: 'Fuel Kiosk', position: { x: 16.5, y: 0, z: 26.5 }, radius: 4.5 },
  { name: 'Home Porch', position: { x: -15.5, y: 0, z: 28.5 }, radius: 4.5 },
];

export const VEHICLE_ENTER_RADIUS = 4.6;

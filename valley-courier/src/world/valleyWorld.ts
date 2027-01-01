import * as THREE from 'three';
import {
  addFixedBoxCollider,
  addFixedCylinderCollider,
  type PhysicsContext,
} from '../physics/physicsWorld';
import {
  WORLD_HALF_EXTENT,
  WORLD_SIZE_METERS,
  type AtmosphereMode,
  type BoxObstacleSpec,
  type TimeOfDay,
  type Vec3,
} from '../types/state';
import { buildCargoMesh, type CargoKind } from './cargoShapes';
import { createLifeExtras } from './lifeExtras';
import { INTERACT_ZONES, LANDMARKS, POINTS } from './valleyLayout';
import { buildWaterFeatures } from './waterFeatures';

const GROUND_THICKNESS = 2;
const WALL_HEIGHT = 12;
const WALL_THICKNESS = 4;

export interface MissionVisualState {
  readonly targetPos: Vec3 | null;
  readonly showCollectProp: boolean;
  readonly cargoKind: CargoKind;
  readonly beaconColor: number;
  readonly aiPos: Vec3 | null;
  readonly aiYaw: number;
  readonly aiColor: number;
}

export interface ValleyWorldHandles {
  readonly setJobMarkers: (pickupActive: boolean, dropoffPos: Vec3 | null) => void;
  readonly setMissionVisuals: (state: MissionVisualState) => void;
  readonly setTimeOfDay: (timeOfDay: TimeOfDay, missionAtmosphere: AtmosphereMode) => number;
  readonly animate: (timeSeconds: number) => void;
  readonly getBuildingCount: () => number;
  readonly getStreetLightCount: () => number;
  readonly getBridgeCount: () => number;
  readonly getFountainCount: () => number;
  readonly getStudentCount: () => number;
  readonly getAnimalCount: () => number;
}

export function buildValleyWorld(scene: THREE.Scene, physics: PhysicsContext): ValleyWorldHandles {
  const sky = addLightingAndSky(scene);
  addGroundPlane(scene, physics);
  addBoundaryWalls(scene, physics);
  addRoadNetwork(scene);
  const waterHandles = buildWaterFeatures(scene, physics);
  const lifeHandles = createLifeExtras(scene);

  const windowGlowMats: THREE.MeshStandardMaterial[] = [];
  let buildingCount = 0;
  addPlayerHouse(scene, physics, windowGlowMats);
  buildingCount += 1;
  addFuelStation(scene, physics);
  buildingCount += 1;
  addFoodShop(scene, physics, windowGlowMats);
  buildingCount += 1;
  addClinic(scene, physics);
  buildingCount += 1;
  buildingCount += addOuterVillages(scene, physics, windowGlowMats);
  buildingCount += addTownDistrictBuildings(scene, physics, windowGlowMats);

  const { count: streetLightCount, nightLights, lampGlowMat } = addStreetLights(scene, physics);
  addMountains(scene, physics);
  addTrees(scene, physics);
  addQuickJobKiosk(scene, physics);

  const pickupBeacon = createBeaconRing(0xf0a830, 1.85);
  pickupBeacon.position.set(
    INTERACT_ZONES.quickJobPickup.position.x,
    0.09,
    INTERACT_ZONES.quickJobPickup.position.z,
  );
  scene.add(pickupBeacon);

  const dropoffBeacon = createBeaconRing(0x2ca87e, 2.2);
  dropoffBeacon.visible = false;
  scene.add(dropoffBeacon);

  const missionBeacon = createMissionBeacon();
  missionBeacon.group.visible = false;
  scene.add(missionBeacon.group);

  const collectProp = createCollectProp();
  collectProp.visible = false;
  scene.add(collectProp);

  const aiActor = createAiVehicleMesh();
  aiActor.group.visible = false;
  scene.add(aiActor.group);

  let appliedKey = '';
  let currentNightFactor = 0;

  function applyWindowAndLampGlow(nightFactor: number, lampEmissive: number, ptIntensity: number): void {
    lampGlowMat.emissiveIntensity = lampEmissive;
    for (const light of nightLights) {
      light.intensity = ptIntensity;
    }
    const winEmissive = 0.15 + nightFactor * 1.45;
    for (const mat of windowGlowMats) {
      mat.emissive.setHex(nightFactor > 0.25 ? 0xffd27a : 0x5c461f);
      mat.emissiveIntensity = winEmissive;
    }
    waterHandles.setNightIntensity(nightFactor);
  }

  function setTimeOfDay(timeOfDay: TimeOfDay, missionAtmosphere: AtmosphereMode): number {
    const key = `${timeOfDay}:${missionAtmosphere}`;
    if (key === appliedKey) {
      return currentNightFactor;
    }
    appliedKey = key;

    // Weather/night missions override sky atmosphere; otherwise player TimeOfDay controls sky & sun/moon/stars
    const effective =
      missionAtmosphere !== 'day' ? missionAtmosphere : timeOfDay;

    if (effective === 'night') {
      scene.background = new THREE.Color(0x0c1428);
      scene.fog = new THREE.Fog(0x0c1428, 85, 340);
      sky.hemi.color.setHex(0x5b76ad);
      sky.hemi.groundColor.setHex(0x161d26);
      sky.hemi.intensity = 0.42;
      sky.sun.color.setHex(0xa8c2f0);
      sky.sun.intensity = 0.48;
      sky.sun.position.set(-140, 130, -90);
      sky.sunDisc.visible = false;
      sky.moonDisc.visible = true;
      sky.starsMat.opacity = 0.92;
      sky.stars.visible = true;
      currentNightFactor = 1;
      applyWindowAndLampGlow(1, 2.2, 34);
    } else if (effective === 'sunset') {
      scene.background = new THREE.Color(0xe08d63);
      scene.fog = new THREE.Fog(0xd98762, 115, 430);
      sky.hemi.color.setHex(0xffc99e);
      sky.hemi.groundColor.setHex(0x5a463a);
      sky.hemi.intensity = 0.78;
      sky.sun.color.setHex(0xffa466);
      sky.sun.intensity = 1.35;
      sky.sun.position.set(-220, 42, -90);
      sky.sunDisc.position.set(-340, 62, -160);
      sky.sunDisc.material.color.setHex(0xffb86b);
      sky.sunDisc.visible = true;
      sky.moonDisc.visible = false;
      sky.starsMat.opacity = 0.25;
      sky.stars.visible = true;
      currentNightFactor = 0.65;
      applyWindowAndLampGlow(0.65, 1.55, 18);
    } else if (effective === 'fog') {
      scene.background = new THREE.Color(0xc5cdd2);
      scene.fog = new THREE.Fog(0xc5cdd2, 22, 115);
      sky.hemi.color.setHex(0xd6dee2);
      sky.hemi.groundColor.setHex(0x606b60);
      sky.hemi.intensity = 0.85;
      sky.sun.color.setHex(0xe8eef0);
      sky.sun.intensity = 0.85;
      sky.sun.position.set(85, 120, 70);
      sky.sunDisc.visible = false;
      sky.moonDisc.visible = false;
      sky.stars.visible = false;
      currentNightFactor = 0.45;
      applyWindowAndLampGlow(0.45, 1.35, 12);
    } else if (effective === 'snow') {
      scene.background = new THREE.Color(0xd9e6f2);
      scene.fog = new THREE.Fog(0xd9e6f2, 35, 165);
      sky.hemi.color.setHex(0xeef6ff);
      sky.hemi.groundColor.setHex(0x9aaab5);
      sky.hemi.intensity = 1.05;
      sky.sun.color.setHex(0xf4f8ff);
      sky.sun.intensity = 1.25;
      sky.sun.position.set(85, 120, 70);
      sky.sunDisc.visible = false;
      sky.moonDisc.visible = false;
      sky.stars.visible = false;
      currentNightFactor = 0.35;
      applyWindowAndLampGlow(0.35, 1.15, 8);
    } else {
      scene.background = new THREE.Color(0x9ed0f0);
      scene.fog = new THREE.Fog(0xb8d9ee, 200, 680);
      sky.hemi.color.setHex(0xe4f3ff);
      sky.hemi.groundColor.setHex(0x5c724f);
      sky.hemi.intensity = 0.98;
      sky.sun.color.setHex(0xfff3dc);
      sky.sun.intensity = 1.9;
      sky.sun.position.set(110, 145, 80);
      sky.sunDisc.position.set(220, 260, 160);
      sky.sunDisc.material.color.setHex(0xfff6cf);
      sky.sunDisc.visible = true;
      sky.moonDisc.visible = false;
      sky.stars.visible = false;
      currentNightFactor = 0;
      applyWindowAndLampGlow(0, 0.55, 0);
    }
    return currentNightFactor;
  }

  function setJobMarkers(pickupActive: boolean, dropoffPos: Vec3 | null): void {
    pickupBeacon.visible = pickupActive;
    if (dropoffPos === null) {
      dropoffBeacon.visible = false;
      return;
    }
    dropoffBeacon.position.set(dropoffPos.x, 0.1, dropoffPos.z);
    dropoffBeacon.visible = true;
  }

  let activeCollectCargoKind: CargoKind | null = null;

  function setMissionVisuals(state: MissionVisualState): void {
    if (state.targetPos === null) {
      missionBeacon.group.visible = false;
      collectProp.visible = false;
    } else {
      missionBeacon.group.position.set(state.targetPos.x, 0, state.targetPos.z);
      missionBeacon.ringMat.color.setHex(state.beaconColor);
      missionBeacon.beamMat.color.setHex(state.beaconColor);
      missionBeacon.group.visible = true;

      if (state.showCollectProp) {
        if (activeCollectCargoKind !== state.cargoKind) {
          activeCollectCargoKind = state.cargoKind;
          collectProp.clear();
          const cargoMesh = buildCargoMesh(state.cargoKind);
          cargoMesh.scale.setScalar(1.35);
          collectProp.add(cargoMesh);
        }
        collectProp.visible = true;
        collectProp.position.set(state.targetPos.x, 1.05, state.targetPos.z);
      } else {
        collectProp.visible = false;
      }
    }

    if (state.aiPos === null) {
      aiActor.group.visible = false;
    } else {
      aiActor.group.visible = true;
      aiActor.group.position.set(state.aiPos.x, 0, state.aiPos.z);
      aiActor.group.rotation.y = state.aiYaw;
      aiActor.bodyMat.color.setHex(state.aiColor);
    }
  }

  function animate(timeSeconds: number): void {
    const pulse = 1 + Math.sin(timeSeconds * 4.2) * 0.08;
    if (pickupBeacon.visible) {
      pickupBeacon.scale.set(pulse, 1, pulse);
      pickupBeacon.position.y = 0.09 + Math.sin(timeSeconds * 3.1) * 0.04;
    }
    if (dropoffBeacon.visible) {
      dropoffBeacon.scale.set(pulse, 1, pulse);
      dropoffBeacon.position.y = 0.1 + Math.sin(timeSeconds * 3.8) * 0.05;
    }
    if (missionBeacon.group.visible) {
      missionBeacon.ring.scale.set(pulse, 1, pulse);
      missionBeacon.beamMat.opacity = 0.16 + Math.sin(timeSeconds * 3.2) * 0.06;
    }
    if (collectProp.visible) {
      collectProp.rotation.y = timeSeconds * 1.9;
      collectProp.position.y = 1.05 + Math.sin(timeSeconds * 3.6) * 0.22;
    }
    waterHandles.animate(timeSeconds);
    lifeHandles.animate(timeSeconds);
  }

  return {
    setJobMarkers,
    setMissionVisuals,
    setTimeOfDay,
    animate,
    getBuildingCount: () => buildingCount,
    getStreetLightCount: () => streetLightCount,
    getBridgeCount: () => waterHandles.getBridgeCount(),
    getFountainCount: () => waterHandles.getFountainCount(),
    getStudentCount: () => lifeHandles.getStudentCount(),
    getAnimalCount: () => lifeHandles.getAnimalCount(),
  };
}

function addLightingAndSky(scene: THREE.Scene): {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  sunDisc: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  moonDisc: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  stars: THREE.Points;
  starsMat: THREE.PointsMaterial;
} {
  const skyColor = 0x9ed0f0;
  scene.background = new THREE.Color(skyColor);
  scene.fog = new THREE.Fog(skyColor, 200, 680);

  const hemi = new THREE.HemisphereLight(0xe4f3ff, 0x5c724f, 0.98);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff3dc, 1.9);
  sun.position.set(110, 145, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 360;
  const shadowExtent = 95;
  sun.shadow.camera.left = -shadowExtent;
  sun.shadow.camera.right = shadowExtent;
  sun.shadow.camera.top = shadowExtent;
  sun.shadow.camera.bottom = -shadowExtent;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(22, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false }),
  );
  sunDisc.position.set(220, 260, 160);
  scene.add(sunDisc);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xf0f4ff, fog: false }),
  );
  moonDisc.position.set(-220, 230, -170);
  moonDisc.visible = false;
  scene.add(moonDisc);

  // Twinkling night sky star field dome
  const starCount = 700;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const theta = ((i * 73.17) % 360) * (Math.PI / 180);
    const phi = Math.acos(0.18 + (((i * 29.71) % 100) / 100) * 0.8);
    const radius = 520 + (i % 7) * 18;
    starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = radius * Math.cos(phi);
    starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starsMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 3.4,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starsMat);
  stars.visible = false;
  scene.add(stars);

  return { hemi, sun, sunDisc, moonDisc, stars, starsMat };
}

function addTownDistrictBuildings(
  scene: THREE.Scene,
  physics: PhysicsContext,
  windowGlowMats: THREE.MeshStandardMaterial[],
): number {
  const wallMats = [
    new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0xd8c3a5, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0xc9d2d8, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: 0xdfb89f, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0xcfd6c4, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0xe5e0d4, roughness: 0.84 }),
  ];
  const roofMats = [
    new THREE.MeshStandardMaterial({ color: 0x8d4534, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x4b5964, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x3b634b, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x6f4d36, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x3a546d, roughness: 0.84 }),
  ];
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.82 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xf4e4b5,
    emissive: 0x5c461f,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  windowGlowMats.push(windowMat);

  const keepClearSpots: readonly Vec3[] = [
    POINTS.meadowWest,
    POINTS.meadowEast,
    POINTS.pineNorth,
    POINTS.ridgeSouth,
    POINTS.orchardNW,
    POINTS.cliffNE,
    POINTS.floodSW,
    POINTS.creekSE,
    POINTS.westCross,
    POINTS.eastCross,
    POINTS.northMid,
    POINTS.southMid,
  ];

  const isClearPlot = (x: number, z: number): boolean => {
    // Keep main crossroads and outer loop roads wide open
    if (Math.abs(x) < 16 || Math.abs(z) < 16) return false;
    if (Math.abs(Math.abs(x) - 140) < 16 || Math.abs(Math.abs(z) - 140) < 16) return false;
    // Keep town core aprons wide open for landmarks, vehicles, and NPCs
    if (Math.abs(x) < 42 && Math.abs(z) < 42) return false;
    // Keep mission off-road target zones unobstructed
    for (const spot of keepClearSpots) {
      if (Math.hypot(x - spot.x, z - spot.z) < 18) return false;
    }
    return true;
  };

  let count = 0;
  // Neat grid inside all 4 quadrants between ±24 and ±116
  const coords = [-116, -96, -76, -56, -34, 34, 56, 76, 96, 116];

  for (let ix = 0; ix < coords.length; ix += 1) {
    const x = coords[ix];
    if (x === undefined) continue;
    for (let iz = 0; iz < coords.length; iz += 1) {
      const z = coords[iz];
      if (z === undefined) continue;
      if (!isClearPlot(x, z)) continue;

      const seed = ix * 31 + iz * 17;
      const width = 9 + (seed % 5) * 1.4;
      const depth = 8 + ((seed + 3) % 4) * 1.5;
      const floors = 1 + ((seed + ix) % 3); // 1, 2, or 3 stories
      const height = floors * 3.4 + 0.8;

      const wallMat = wallMats[seed % wallMats.length];
      const roofMat = roofMats[(seed + 2) % roofMats.length];
      if (wallMat === undefined || roofMat === undefined) continue;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
      mesh.position.set(x, height / 2, z);
      mesh.receiveShadow = true;
      mesh.castShadow = Math.hypot(x, z) < 92;
      scene.add(mesh);

      // Roof parapet or cap
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.7, floors === 1 ? 0.8 : 0.65, depth + 0.7),
        roofMat,
      );
      roof.position.set(x, height + 0.3, z);
      scene.add(roof);

      // Facing side door + windows toward main avenues
      const faceSign = z > 0 ? -1 : 1;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.14), doorMat);
      door.position.set(x, 1.1, z + faceSign * (depth / 2 + 0.04));
      scene.add(door);

      const winBand = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.72, 0.85, 0.12),
        windowMat,
      );
      for (let f = 0; f < floors; f += 1) {
        if (f === 0) continue;
        const wMesh = winBand.clone();
        wMesh.position.set(x, f * 3.4 + 1.9, z + faceSign * (depth / 2 + 0.04));
        scene.add(wMesh);
      }

      addFixedBoxCollider(
        physics,
        { x: width, y: height, z: depth },
        { x, y: height / 2, z },
        { x: 0, y: 0, z: 0, w: 1 },
      );

      count += 1;
    }
  }

  // Extra village ring cottages just outside the riverbanks (guarantees > 100 buildings cleanly)
  const outerCoords: readonly (readonly [number, number])[] = [
    [-170, -112],
    [-170, -88],
    [-170, -28],
    [-170, 28],
    [-170, 48],
    [-170, 112],
    [170, -112],
    [170, -88],
    [170, -28],
    [170, 38],
    [170, 56],
    [170, 112],
    [-112, -170],
    [-76, -170],
    [-40, -170],
    [40, -170],
    [76, -170],
    [112, -170],
    [-112, 170],
    [-76, 170],
    [-40, 170],
    [40, 170],
    [76, 170],
    [112, 170],
  ];

  for (let i = 0; i < outerCoords.length; i += 1) {
    const pos = outerCoords[i];
    if (pos === undefined) continue;
    const [x, z] = pos;
    const w = 10 + (i % 3) * 1.5;
    const d = 9 + ((i + 1) % 3) * 1.2;
    const h = 4.2 + (i % 2) * 3.0;
    const wallMat = wallMats[i % wallMats.length];
    const roofMat = roofMats[(i + 1) % roofMats.length];
    if (wallMat === undefined || roofMat === undefined) continue;

    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    house.position.set(x, h / 2, z);
    house.receiveShadow = true;
    scene.add(house);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.75, d + 0.8), roofMat);
    roof.position.set(x, h + 0.35, z);
    scene.add(roof);

    addFixedBoxCollider(
      physics,
      { x: w, y: h, z: d },
      { x, y: h / 2, z },
      { x: 0, y: 0, z: 0, w: 1 },
    );

    count += 1;
  }

  return count;
}

function addStreetLights(
  scene: THREE.Scene,
  physics: PhysicsContext,
): { count: number; nightLights: THREE.PointLight[]; lampGlowMat: THREE.MeshStandardMaterial } {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.7 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xffde88,
    emissiveIntensity: 0.7,
    roughness: 0.25,
  });

  const positions: Array<[number, number, number]> = []; // [x, z, armDirYaw]
  // Main Avenue (North-South)
  for (let z = -126; z <= 126; z += 28) {
    if (Math.abs(z) < 8) continue;
    positions.push([-7.2, z, 0]);
    positions.push([7.2, z, Math.PI]);
  }
  // Cross Town Road (East-West)
  for (let x = -126; x <= 126; x += 28) {
    if (Math.abs(x) < 10) continue;
    positions.push([x, -7.2, Math.PI / 2]);
    positions.push([x, 7.2, -Math.PI / 2]);
  }
  // Outer loop corners & village stops
  positions.push(
    [-133, -133, 0],
    [133, -133, Math.PI],
    [-133, 133, 0],
    [133, 133, Math.PI],
  );

  const nightLights: THREE.PointLight[] = [];
  for (let i = 0; i < positions.length; i += 1) {
    const entry = positions[i];
    if (entry === undefined) continue;
    const [x, z, armYaw] = entry;

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = armYaw;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8), poleMat);
    pole.position.y = 2.7;
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.12), poleMat);
    arm.position.set(0.55, 5.32, 0);
    group.add(arm);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lampGlowMat);
    bulb.position.set(1.05, 5.16, 0);
    group.add(bulb);

    scene.add(group);
    addFixedCylinderCollider(physics, 0.18, 5.4, { x, y: 2.7, z });

    // Add real point lights near the town core so night missions genuinely glow
    if (Math.hypot(x, z) < 38 && i % 2 === 0) {
      const pt = new THREE.PointLight(0xffdca0, 0, 28, 1.5);
      pt.position.set(x, 5.0, z);
      scene.add(pt);
      nightLights.push(pt);
    }
  }

  return { count: positions.length, nightLights, lampGlowMat };
}

function createMissionBeacon(): {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x25a5d8, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.6, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  group.add(ring);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x25a5d8,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 36, 16, 1, true), beamMat);
  beam.position.y = 18;
  group.add(beam);

  return { group, ring, ringMat, beamMat };
}

function createCollectProp(): THREE.Group {
  const group = new THREE.Group();
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.95, 0.95),
    new THREE.MeshStandardMaterial({
      color: 0xe69f2c,
      emissive: 0x6e4408,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    }),
  );
  crate.castShadow = true;
  group.add(crate);

  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.99, 0.18, 0.99),
    new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.6 }),
  );
  group.add(band);
  return group;
}

function createAiVehicleMesh(): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.name = 'ai-mission-vehicle';
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc94d3a, roughness: 0.5 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf0ede6, roughness: 0.5 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 4.2), bodyMat);
  body.position.y = 0.82;
  body.castShadow = true;
  group.add(body);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.85, 2.2), cabinMat);
  cab.position.set(0, 1.56, -0.1);
  cab.castShadow = true;
  group.add(cab);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12),
    new THREE.MeshBasicMaterial({ color: 0xffc83b }),
  );
  beacon.position.set(0, 2.1, -0.1);
  group.add(beacon);

  for (const [wx, wz] of [
    [-0.96, 1.35],
    [0.96, 1.35],
    [-0.96, -1.35],
    [0.96, -1.35],
  ] as const) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.42, wz);
    group.add(wheel);
  }

  return { group, bodyMat };
}

function createGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('Failed to create 2D canvas context for grass texture');
  }

  ctx.fillStyle = '#6f8f5b';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#688654';
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
  ctx.fillStyle = '#789864';
  for (let i = 0; i < 64; i += 1) {
    ctx.fillRect((i * 97) % size, (i * 151) % size, 8, 8);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(WORLD_SIZE_METERS / 18, WORLD_SIZE_METERS / 18);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addGroundPlane(scene: THREE.Scene, physics: PhysicsContext): void {
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD_SIZE_METERS, GROUND_THICKNESS, WORLD_SIZE_METERS),
    new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.96, metalness: 0 }),
  );
  ground.name = 'valley-ground-500x500';
  ground.position.set(0, -GROUND_THICKNESS / 2, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  addFixedBoxCollider(
    physics,
    { x: WORLD_SIZE_METERS, y: GROUND_THICKNESS, z: WORLD_SIZE_METERS },
    { x: 0, y: -GROUND_THICKNESS / 2, z: 0 },
    { x: 0, y: 0, z: 0, w: 1 },
  );
}

function addBoundaryWalls(scene: THREE.Scene, physics: PhysicsContext): void {
  const offset = WORLD_HALF_EXTENT + WALL_THICKNESS / 2;
  const walls: BoxObstacleSpec[] = [
    {
      name: 'boundary-north',
      size: { x: WORLD_SIZE_METERS + WALL_THICKNESS * 2, y: WALL_HEIGHT, z: WALL_THICKNESS },
      position: { x: 0, y: WALL_HEIGHT / 2, z: -offset },
      color: 0x56646a,
      roughness: 0.96,
      castShadow: false,
    },
    {
      name: 'boundary-south',
      size: { x: WORLD_SIZE_METERS + WALL_THICKNESS * 2, y: WALL_HEIGHT, z: WALL_THICKNESS },
      position: { x: 0, y: WALL_HEIGHT / 2, z: offset },
      color: 0x56646a,
      roughness: 0.96,
      castShadow: false,
    },
    {
      name: 'boundary-west',
      size: { x: WALL_THICKNESS, y: WALL_HEIGHT, z: WORLD_SIZE_METERS },
      position: { x: -offset, y: WALL_HEIGHT / 2, z: 0 },
      color: 0x56646a,
      roughness: 0.96,
      castShadow: false,
    },
    {
      name: 'boundary-east',
      size: { x: WALL_THICKNESS, y: WALL_HEIGHT, z: WORLD_SIZE_METERS },
      position: { x: offset, y: WALL_HEIGHT / 2, z: 0 },
      color: 0x56646a,
      roughness: 0.96,
      castShadow: false,
    },
  ];
  for (const wall of walls) {
    addSolidBox(scene, physics, wall);
  }
}

function addRoadNetwork(scene: THREE.Scene): void {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x454a50, roughness: 0.92 });
  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x9b9282, roughness: 0.96 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8c35a, roughness: 0.72 });

  const addRoadStrip = (
    name: string,
    x: number,
    z: number,
    width: number,
    length: number,
    vertical: boolean,
  ): void => {
    const sx = vertical ? width : length;
    const sz = vertical ? length : width;

    const shoulder = new THREE.Mesh(
      new THREE.BoxGeometry(sx + (vertical ? 1.8 : 0), 0.02, sz + (vertical ? 0 : 1.8)),
      shoulderMat,
    );
    shoulder.position.set(x, 0.01, z);
    shoulder.receiveShadow = true;
    scene.add(shoulder);

    const surface = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.03, sz), roadMat);
    surface.name = name;
    surface.position.set(x, 0.025, z);
    surface.receiveShadow = true;
    scene.add(surface);

    const dashCount = Math.floor(length / 9);
    const dashLen = 4.2;
    const startOffset = -((dashCount - 1) * 9) / 2;
    for (let i = 0; i < dashCount; i += 1) {
      const offset = startOffset + i * 9;
      if (Math.abs(offset) < 6 && (Math.abs(x) < 1 || Math.abs(z) < 1)) {
        continue;
      }
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(vertical ? 0.22 : dashLen, 0.01, vertical ? dashLen : 0.22),
        stripeMat,
      );
      dash.position.set(vertical ? x : x + offset, 0.046, vertical ? z + offset : z);
      scene.add(dash);
    }
  };

  addRoadStrip('road-main-ns', 0, 0, 10, 290, true);
  addRoadStrip('road-cross-ew', 0, 0, 10, 290, false);
  addRoadStrip('road-loop-north', 0, -140, 8, 288, false);
  addRoadStrip('road-loop-south', 0, 140, 8, 288, false);
  addRoadStrip('road-loop-west', -140, 0, 8, 272, true);
  addRoadStrip('road-loop-east', 140, 0, 8, 272, true);
  addRoadStrip('road-mall-south', 0, 186, 10, 56, true);

  const apronMat = new THREE.MeshStandardMaterial({ color: 0x707479, roughness: 0.92 });
  const aprons: Array<[string, number, number, number, number]> = [
    ['apron-house', -12.5, 16, 15, 22],
    ['apron-fuel', 16, 18, 22, 24],
    ['apron-food', -16, -20, 22, 18],
    ['apron-clinic', 16.5, -22, 23, 18],
  ];
  for (const [name, x, z, w, d] of aprons) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), apronMat);
    pad.name = name;
    pad.position.set(x, 0.018, z);
    pad.receiveShadow = true;
    scene.add(pad);
  }
}

function addPlayerHouse(
  scene: THREE.Scene,
  physics: PhysicsContext,
  windowGlowMats: THREE.MeshStandardMaterial[],
): void {
  const { x, z } = LANDMARKS.houseCenter;
  addSolidBox(scene, physics, {
    name: 'house-body',
    size: { x: 9, y: 4.2, z: 11 },
    position: { x, y: 2.1, z },
    color: 0xd9c2a2,
    roughness: 0.85,
  });

  const porch = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.2, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x8a6445, roughness: 0.9 }),
  );
  porch.position.set(x + 5.8, 0.1, z);
  porch.receiveShadow = true;
  porch.castShadow = true;
  scene.add(porch);

  const roof = createGableRoof(10.6, 2.8, 12.6, 0x9f432e);
  roof.position.set(x, 4.2, z);
  roof.rotation.y = Math.PI / 2;
  scene.add(roof);

  addSolidBox(scene, physics, {
    name: 'house-chimney',
    size: { x: 1.1, y: 2.4, z: 1.1 },
    position: { x: x - 2, y: 6.1, z: z - 2.6 },
    color: 0x706963,
    roughness: 0.94,
  });

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 2.4, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x4d3424, roughness: 0.8 }),
  );
  door.position.set(x + 4.52, 1.2, z);
  scene.add(door);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0xf7e3a6,
    emissive: 0x6b5220,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  windowGlowMats.push(winMat);
  for (const offsetZ of [-3.2, 3.2]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 1.6), winMat);
    win.position.set(x + 4.52, 2.35, z + offsetZ);
    scene.add(win);
  }

  const sign = createTextSign('HOME', '#2c4138', '#f5efe1', 2.8, 0.8);
  sign.position.set(x + 4.7, 3.65, z);
  sign.rotation.y = Math.PI / 2;
  scene.add(sign);

  const porchMarker = createBeaconRing(0xc25532, 1.55);
  porchMarker.position.set(INTERACT_ZONES.houseEat.position.x, 0.05, INTERACT_ZONES.houseEat.position.z);
  scene.add(porchMarker);
}

function addFuelStation(scene: THREE.Scene, physics: PhysicsContext): void {
  const { x, z } = LANDMARKS.fuelStationCenter;
  addSolidBox(scene, physics, {
    name: 'fuel-booth',
    size: { x: 6, y: 3.4, z: 7 },
    position: { x: x + 3, y: 1.7, z },
    color: 0xebe6db,
    roughness: 0.78,
  });

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.75, 14),
    new THREE.MeshStandardMaterial({ color: 0x226d6d, roughness: 0.6 }),
  );
  canopy.position.set(x - 6, 4.9, z);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  scene.add(canopy);

  const canopyTrim = new THREE.Mesh(
    new THREE.BoxGeometry(10.7, 0.25, 14.2),
    new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.6 }),
  );
  canopyTrim.position.set(x - 6, 4.42, z);
  scene.add(canopyTrim);

  for (const dz of [-5.2, 5.2]) {
    addSolidBox(scene, physics, {
      name: `fuel-pillar-${dz}`,
      size: { x: 0.55, y: 4.4, z: 0.55 },
      position: { x: x - 9.8, y: 2.2, z: z + dz },
      color: 0xd8d3c8,
      roughness: 0.7,
    });
  }

  for (const dz of [-2.8, 2.8]) {
    addSolidBox(scene, physics, {
      name: `fuel-pump-${dz}`,
      size: { x: 1.2, y: 1.9, z: 0.85 },
      position: { x: x - 4.8, y: 0.95, z: z + dz },
      color: 0xc84f34,
      roughness: 0.55,
    });
  }

  addSolidBox(scene, physics, {
    name: 'fuel-pylon-pole',
    size: { x: 0.6, y: 6.2, z: 0.6 },
    position: { x: x - 12.2, y: 3.1, z: z + 9.2 },
    color: 0x454d54,
    roughness: 0.7,
  });
  const pylonSign = createTextSign('FUEL  $20 / 25L', '#1e5858', '#f6f2e8', 4.6, 1.45);
  pylonSign.position.set(x - 12.2, 6.7, z + 9.2);
  pylonSign.rotation.y = -Math.PI / 2;
  scene.add(pylonSign);

  const canopySign = createTextSign('VALLEY FUEL', '#1b5555', '#f7f3ea', 6.2, 1.0);
  canopySign.position.set(x - 11.32, 4.92, z);
  canopySign.rotation.y = -Math.PI / 2;
  scene.add(canopySign);
}

function addFoodShop(
  scene: THREE.Scene,
  physics: PhysicsContext,
  windowGlowMats: THREE.MeshStandardMaterial[],
): void {
  const { x, z } = LANDMARKS.foodShopCenter;
  addSolidBox(scene, physics, {
    name: 'food-shop-body',
    size: { x: 11, y: 4.4, z: 8 },
    position: { x, y: 2.2, z },
    color: 0xefe5d1,
    roughness: 0.82,
  });

  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.7, 8.6),
    new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.78 }),
  );
  parapet.position.set(x, 4.65, z);
  parapet.castShadow = true;
  scene.add(parapet);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.25, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x3d7d52, roughness: 0.75 }),
  );
  awning.position.set(x + 0.5, 3.05, z + 5.1);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  scene.add(awning);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.4, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.8 }),
  );
  door.position.set(x + 1.4, 1.2, z + 4.02);
  scene.add(door);

  const shopWinMat = new THREE.MeshStandardMaterial({
    color: 0xf4e4bb,
    emissive: 0x5c4720,
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });
  windowGlowMats.push(shopWinMat);
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 0.14), shopWinMat);
  win.position.set(x - 2.2, 1.8, z + 4.02);
  scene.add(win);

  addSolidBox(scene, physics, {
    name: 'food-crate-1',
    size: { x: 1.3, y: 0.9, z: 1.0 },
    position: { x: x - 3.6, y: 0.45, z: z + 5.2 },
    color: 0xb6864c,
    roughness: 0.9,
  });
  addSolidBox(scene, physics, {
    name: 'food-crate-2',
    size: { x: 1.1, y: 0.75, z: 1.0 },
    position: { x: x - 2.1, y: 0.375, z: z + 5.2 },
    color: 0xa47440,
    roughness: 0.9,
  });

  const sign = createTextSign('FOOD SHOP  $12', '#2c5b3b', '#f8f3e8', 6.8, 1.15);
  sign.position.set(x + 0.5, 4.7, z + 4.35);
  scene.add(sign);

  const marker = createBeaconRing(0x4c9e64, 1.55);
  marker.position.set(INTERACT_ZONES.foodShop.position.x, 0.05, INTERACT_ZONES.foodShop.position.z);
  scene.add(marker);
}

function addClinic(scene: THREE.Scene, physics: PhysicsContext): void {
  const { x, z } = LANDMARKS.clinicCenter;
  addSolidBox(scene, physics, {
    name: 'clinic-body',
    size: { x: 13, y: 5.2, z: 10 },
    position: { x, y: 2.6, z },
    color: 0xf1f4f6,
    roughness: 0.76,
  });

  const band = new THREE.Mesh(
    new THREE.BoxGeometry(13.4, 0.7, 10.4),
    new THREE.MeshStandardMaterial({ color: 0x35688f, roughness: 0.65 }),
  );
  band.position.set(x, 5.2, z);
  band.castShadow = true;
  scene.add(band);

  const crossMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.6 });
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.0, 0.16), crossMat);
  crossV.position.set(x - 3.6, 3.2, z + 5.04);
  scene.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 0.16), crossMat);
  crossH.position.set(x - 3.6, 3.2, z + 5.04);
  scene.add(crossH);

  const bay = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.35, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x35688f, roughness: 0.68 }),
  );
  bay.position.set(x + 1.8, 3.3, z + 6.4);
  bay.castShadow = true;
  scene.add(bay);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.6, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x5c84a2, roughness: 0.4 }),
  );
  door.position.set(x + 1.8, 1.3, z + 5.03);
  scene.add(door);

  const sign = createTextSign('VALLEY CLINIC', '#264d6b', '#f4f7f9', 6.4, 1.1);
  sign.position.set(x + 0.5, 5.25, z + 5.24);
  scene.add(sign);
}

function addOuterVillages(
  scene: THREE.Scene,
  physics: PhysicsContext,
  windowGlowMats: THREE.MeshStandardMaterial[],
): number {
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.78 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x3f4750, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.35, metalness: 0.55 });
  const logMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2e, roughness: 0.92 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xd9a843, roughness: 0.92 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.9 });

  // 1. PINE RIDGE — Cozy Alpine Lodge with firewood stack
  {
    const { x, z } = LANDMARKS.northVillage;
    addSolidBox(scene, physics, {
      name: 'north-village-stone-base',
      size: { x: 12, y: 1.4, z: 9.5 },
      position: { x, y: 0.7, z },
      color: 0x767a7e,
      roughness: 0.95,
      castShadow: false,
    });
    addSolidBox(scene, physics, {
      name: 'north-village-lodge',
      size: { x: 11.4, y: 3.8, z: 9 },
      position: { x, y: 3.3, z },
      color: 0xc9ab84,
      roughness: 0.86,
      castShadow: false,
    });
    const roof = createGableRoof(13, 3.0, 10.6, 0x4b3b30);
    roof.position.set(x, 5.2, z);
    scene.add(roof);
    const wood = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 1.2), logMat);
    wood.position.set(x - 4.2, 0.65, z + 5.2);
    scene.add(wood);
    const sign = createTextSign('PINE RIDGE LODGE', '#4a3a2f', '#f6f2e8', 6.4, 1.0);
    sign.position.set(x, 4.3, z + 4.8);
    scene.add(sign);
  }

  // 2. SCHOOL — Red brick schoolhouse, bell tower/cupola, clock face, flagpole & playground bench
  {
    const { x, z } = LANDMARKS.westSchool;
    addSolidBox(scene, physics, {
      name: 'west-school-main',
      size: { x: 12, y: 5.2, z: 16 },
      position: { x, y: 2.6, z },
      color: 0xb04839,
      roughness: 0.85,
      castShadow: false,
    });
    const roof = createGableRoof(13.4, 2.8, 17.4, 0x3b444c);
    roof.position.set(x, 5.2, z);
    roof.rotation.y = Math.PI / 2;
    scene.add(roof);

    // Tall arched classroom windows facing the schoolyard (+X)
    const winMat = new THREE.MeshStandardMaterial({ color: 0xf4e8be, emissive: 0x5e4c24, emissiveIntensity: 0.25 });
    windowGlowMats.push(winMat);
    for (const wz of [-5.2, 0, 5.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 2.4), winMat);
      win.position.set(x + 6.04, 2.8, z + wz);
      scene.add(win);
    }

    // White bell tower cupola + spire + clock
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 3.2), whiteMat);
    tower.position.set(x + 2.4, 7.6, z);
    scene.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.4, 4), darkSlateMat);
    spire.position.set(x + 2.4, 10.3, z);
    spire.rotation.y = Math.PI / 4;
    scene.add(spire);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 16), whiteMat);
    clock.rotation.z = Math.PI / 2;
    clock.position.set(x + 4.04, 7.6, z);
    scene.add(clock);

    // Flagpole with bright waving flag in front of the schoolyard
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 8.2, 8), metalMat);
    pole.position.set(x + 11.5, 4.1, z - 10);
    scene.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.3, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.65 }),
    );
    flag.position.set(x + 11.5, 7.4, z - 8.9);
    scene.add(flag);

    const sign = createTextSign('VALLEY SCHOOL', '#7a2f22', '#f6f2e8', 6.8, 1.1);
    sign.position.set(x + 6.2, 4.7, z);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);
  }

  // 3. VALLEY FARM — Iconic red barn with white X-doors, silver cylindrical silo, hay bales & fenced animal pasture
  {
    const { x, z } = LANDMARKS.swFarm;
    addSolidBox(scene, physics, {
      name: 'sw-farm-barn',
      size: { x: 11, y: 6.0, z: 14 },
      position: { x, y: 3.0, z },
      color: 0xa43428,
      roughness: 0.86,
      castShadow: false,
    });
    const barnRoof = createGableRoof(12.6, 3.6, 15.6, 0x4b443e);
    barnRoof.position.set(x, 6.0, z);
    scene.add(barnRoof);

    // Classic white X-brace barn door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.8, 4.2), whiteMat);
    door.position.set(x + 5.55, 1.9, z);
    scene.add(door);
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.8, 0.25), new THREE.MeshStandardMaterial({ color: 0x7d251d }));
    crossA.position.set(x + 5.58, 1.9, z);
    crossA.rotation.x = 0.78;
    scene.add(crossA);
    const crossB = crossA.clone();
    crossB.rotation.x = -0.78;
    scene.add(crossB);

    // Tall silver grain silo beside the barn
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 11.5, 16), metalMat);
    silo.position.set(x - 2, 5.75, z - 10.5);
    scene.add(silo);
    const siloDome = new THREE.Mesh(
      new THREE.SphereGeometry(3.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      metalMat,
    );
    siloDome.position.set(x - 2, 11.5, z - 10.5);
    scene.add(siloDome);
    addFixedBoxCollider(physics, { x: 5.8, y: 11.5, z: 5.8 }, { x: x - 2, y: 5.75, z: z - 10.5 }, { x: 0, y: 0, z: 0, w: 1 });

    // Hay bales
    for (const [hx, hz] of [[7.5, 5.2], [7.5, 7.6], [9.5, 6.4]] as const) {
      const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.3, 12), hayMat);
      hay.rotation.z = Math.PI / 2;
      hay.position.set(x + hx, 0.85, z + hz);
      scene.add(hay);
    }

    // Wooden fence corral behind the barn for the cows, sheep & pigs
    const px = x - 18;
    const pz = z;
    const fw = 18;
    const fd = 18;
    for (const side of [-1, 1]) {
      const railNS = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.95, 0.25), fenceMat);
      railNS.position.set(px, 0.65, pz + side * (fd / 2));
      scene.add(railNS);

      const railEW = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, fd), fenceMat);
      railEW.position.set(px + side * (fw / 2), 0.65, pz);
      scene.add(railEW);
    }

    const sign = createTextSign('VALLEY FARM', '#73261d', '#f6f2e8', 6.4, 1.1);
    sign.position.set(x + 5.7, 5.1, z);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);
  }

  // (South Bridge stone gatehouse removed per user request — road now leads cleanly to Valley Mall & Shops)

  // 5. TIMBER MILL — Industrial sawmill shed with stacked logs & smokestack
  {
    const { x, z } = LANDMARKS.eastMill;
    addSolidBox(scene, physics, {
      name: 'east-mill-shed',
      size: { x: 13, y: 5.0, z: 12 },
      position: { x, y: 2.5, z },
      color: 0x9c7246,
      roughness: 0.88,
      castShadow: false,
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.7, 13.2), darkSlateMat);
    roof.position.set(x, 5.2, z);
    scene.add(roof);

    // Tall smokestack
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 10.5, 10), darkSlateMat);
    stack.position.set(x + 3.5, 7.8, z - 3.5);
    scene.add(stack);

    // Stacked raw timber log piles
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3 - row; col += 1) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 5.6, 10), logMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(x - 8.5 + col * 0.95 + row * 0.45, 0.45 + row * 0.78, z + 6.5);
        scene.add(log);
      }
    }

    const sign = createTextSign('TIMBER MILL', '#5e4328', '#f6f2e8', 6.4, 1.1);
    sign.position.set(x - 6.65, 4.3, z);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }

  // 6. LOOKOUT — Tall wooden fire lookout tower on stilts with observation deck & radio mast
  {
    const { x, z } = LANDMARKS.seLookout;
    // 4 tall timber stilt legs
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.2, 0.55), logMat);
        leg.position.set(x + sx, 4.1, z + sz);
        leg.castShadow = true;
        scene.add(leg);
      }
    }
    addFixedBoxCollider(physics, { x: 5.4, y: 8.2, z: 5.4 }, { x, y: 4.1, z }, { x: 0, y: 0, z: 0, w: 1 });

    // Wrap-around observation deck & railing
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.4, 8.2), fenceMat);
    deck.position.set(x, 8.2, z);
    scene.add(deck);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 5.6), new THREE.MeshStandardMaterial({ color: 0xdde6ea, roughness: 0.75 }));
    cabin.position.set(x, 10.2, z);
    scene.add(cabin);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(5.75, 1.2, 5.75),
      new THREE.MeshStandardMaterial({ color: 0x8cc2de, emissive: 0x3b6378, emissiveIntensity: 0.35 }),
    );
    glass.position.set(x, 10.7, z);
    scene.add(glass);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.8, 4), new THREE.MeshStandardMaterial({ color: 0x245e5a, roughness: 0.72 }));
    roof.position.set(x, 13.4, z);
    roof.rotation.y = Math.PI / 4;
    scene.add(roof);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.5, 6), metalMat);
    mast.position.set(x, 16.5, z);
    scene.add(mast);

    const sign = createTextSign('LOOKOUT TOWER', '#234a48', '#f6f2e8', 6.4, 1.1);
    sign.position.set(x - 4.2, 8.3, z);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }

  return 5;
}

function addQuickJobKiosk(scene: THREE.Scene, physics: PhysicsContext): void {
  const { x, z } = INTERACT_ZONES.quickJobPickup.position;
  addSolidBox(scene, physics, {
    name: 'quick-job-post',
    size: { x: 1.0, y: 1.6, z: 1.0 },
    position: { x, y: 0.8, z },
    color: 0xd98e2b,
    roughness: 0.65,
  });

  const sign = createTextSign('JOBS $18', '#8c5612', '#fff7e6', 2.4, 0.65);
  sign.position.set(x, 2.15, z);
  sign.rotation.y = Math.PI / 4;
  scene.add(sign);
}

function addMountains(scene: THREE.Scene, physics: PhysicsContext): void {
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x62706f, roughness: 0.96 });
  const rockAltMat = new THREE.MeshStandardMaterial({ color: 0x556465, roughness: 0.96 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: 0.9 });

  // Placed far outside ±330 so Football Stadium (-242, west goal -275) and Race Track (+248, grandstand +304) have wide open grass clearance
  const peaks: Array<[number, number, number, number, boolean]> = [
    [-405, -405, 82, 112, true],
    [-230, -415, 88, 124, true],
    [-45, -425, 84, 118, true],
    [135, -420, 90, 128, true],
    [395, -400, 82, 110, true],
    [-420, -185, 78, 108, true],
    [-430, 0, 76, 104, false],
    [-420, 185, 78, 106, true],
    [-395, 405, 84, 114, true],
    [-180, 418, 82, 112, true],
    [45, 425, 88, 122, true],
    [245, 415, 80, 110, true],
    [420, 185, 80, 112, true],
    [430, 0, 76, 102, false],
    [420, -185, 82, 114, true],
  ];

  for (let i = 0; i < peaks.length; i += 1) {
    const entry = peaks[i];
    if (entry === undefined) continue;
    const [x, z, radius, height, snowCapped] = entry;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7),
      i % 2 === 0 ? rockMat : rockAltMat,
    );
    cone.position.set(x, height / 2 - 2, z);
    cone.rotation.y = (i * 0.7) % Math.PI;
    scene.add(cone);

    if (snowCapped) {
      const capHeight = height * 0.28;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.29, capHeight, 7), snowMat);
      cap.position.set(x, height - capHeight / 2 - 1.9, z);
      cap.rotation.y = cone.rotation.y;
      scene.add(cap);
    }

    addFixedCylinderCollider(physics, radius * 0.56, 20, { x, y: 10, z });
  }
}

function addTrees(scene: THREE.Scene, physics: PhysicsContext): void {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.94 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2f5a3e, roughness: 0.88 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x3b6a48, roughness: 0.88 });

  const treePositions: Array<[number, number, number]> = [
    [-45, 22, 1.15],
    [45, 22, 1.2],
    [-45, -22, 1.1],
    [45, -22, 1.25],
    [-22, 46, 1.05],
    [22, 46, 1.15],
    [-22, -46, 1.1],
    [22, -46, 1.2],
    [-124, -124, 1.4],
    [124, -124, 1.45],
    [-124, 124, 1.35],
    [124, 124, 1.4],
    [-166, -18, 1.35],
    [166, -18, 1.3],
    [-166, 18, 1.4],
    [166, 18, 1.35],
    [-16, -166, 1.4],
    [16, -166, 1.35],
    [-16, 166, 1.45],
    [16, 166, 1.35],
  ];

  for (let i = 0; i < treePositions.length; i += 1) {
    const entry = treePositions[i];
    if (entry === undefined) continue;
    const [x, z, scale] = entry;
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const trunkH = 2.4 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * scale, 0.36 * scale, trunkH, 7),
      trunkMat,
    );
    trunk.position.y = trunkH / 2;
    group.add(trunk);

    const mat = i % 2 === 0 ? leafMatA : leafMatB;
    const lower = new THREE.Mesh(new THREE.ConeGeometry(2.1 * scale, 4.2 * scale, 7), mat);
    lower.position.y = trunkH + 1.4 * scale;
    group.add(lower);

    const upper = new THREE.Mesh(new THREE.ConeGeometry(1.5 * scale, 3.6 * scale, 7), mat);
    upper.position.y = trunkH + 3.4 * scale;
    group.add(upper);

    scene.add(group);
    addFixedCylinderCollider(physics, 0.45 * scale, 3.5 * scale, { x, y: 1.75 * scale, z });
  }
}

function createGableRoof(width: number, height: number, depth: number, color: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.translate(0, 0, -depth / 2);

  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.86 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createTextSign(
  text: string,
  bgColor: string,
  fgColor: string,
  width: number,
  height: number,
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error(`Failed to create 2D canvas context for sign: ${text}`);
  }

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = fgColor;
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.14),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.65 }),
  );
}

function createBeaconRing(color: number, radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.25, radius, 32),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  return ring;
}

function addSolidBox(scene: THREE.Scene, physics: PhysicsContext, spec: BoxObstacleSpec): void {
  const geometry = new THREE.BoxGeometry(spec.size.x, spec.size.y, spec.size.z);
  const material = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: spec.roughness,
    metalness: spec.metalness ?? 0.04,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = spec.name;
  mesh.position.set(spec.position.x, spec.position.y, spec.position.z);
  mesh.castShadow = spec.castShadow ?? true;
  mesh.receiveShadow = true;

  if (spec.rotationEuler !== undefined) {
    mesh.rotation.set(spec.rotationEuler.x, spec.rotationEuler.y, spec.rotationEuler.z);
  }

  scene.add(mesh);
  addFixedBoxCollider(physics, spec.size, spec.position, {
    x: mesh.quaternion.x,
    y: mesh.quaternion.y,
    z: mesh.quaternion.z,
    w: mesh.quaternion.w,
  });
}

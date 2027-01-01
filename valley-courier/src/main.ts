import './style.css';
import * as THREE from 'three';
import { createSoundSystem } from './audio/soundSystem';
import { createThirdPersonCamera } from './camera/thirdPersonCamera';
import { createEconomySystem, ECONOMY_CONFIG } from './economy/economySystem';
import { createInputController } from './input/inputManager';
import { createMissionRunner, type MissionStepEvents } from './missions/missionRunner';
import { createQuickJobSystem } from './missions/quickJobSystem';
import { createPhysicsContext, stepPhysicsWorld } from './physics/physicsWorld';
import { createPlayerController } from './player/playerController';
import { createRaceSystem, RACE_CONFIG } from './racing/raceSystem';
import { clearSave, loadGame, saveGame, type SaveData } from './save/saveSystem';
import { createFootballSystem, STADIUM_CONFIG } from './stadium/footballSystem';
import {
  FIXED_TIME_STEP,
  MAX_FRAME_DELTA,
  type CharacterGender,
  type InteractPrompt,
  type PlayMode,
  type TimeOfDay,
  type Vec3,
  type VehicleFuelHud,
} from './types/state';
import { createHudView, renderFatalError, requireElement } from './ui/hud';
import { VEHICLE_CATALOG } from './vehicle/vehicleCatalog';
import { getRequiredVehicleLabel } from './vehicle/cargoCapacity';
import { createVehicleController, type VehicleController } from './vehicle/vehicleController';
import { CARGO_LABELS } from './world/cargoShapes';
import { buildMallAndShops, MALL_ITEMS, type MallItemSpec } from './world/mallAndShops';
import { createNpcSystem } from './world/npcSystem';
import { INTERACT_ZONES, VALLEY_SPAWN, VEHICLE_ENTER_RADIUS } from './world/valleyLayout';
import { buildValleyWorld } from './world/valleyWorld';

const FOOT_CAMERA_DISTANCE = 5.6;

function nextTimeOfDay(current: TimeOfDay): TimeOfDay {
  if (current === 'day') return 'sunset';
  if (current === 'sunset') return 'night';
  return 'day';
}

function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

function distanceXZ(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

async function startGame(): Promise<void> {
  const canvas = requireElement<HTMLCanvasElement>('game-canvas');
  const hud = createHudView();
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const physics = await createPhysicsContext();

  const worldHandles = buildValleyWorld(scene, physics);
  const mallAndShops = buildMallAndShops(scene, physics);
  const npcs = createNpcSystem(scene);
  const raceSystem = createRaceSystem(scene, physics);
  const football = createFootballSystem(scene, physics);
  const player = createPlayerController(scene, physics, VALLEY_SPAWN.playerStart, 'male');
  const vehicles: readonly VehicleController[] = VEHICLE_CATALOG.map((spec) =>
    createVehicleController(scene, physics, spec),
  );
  const cameraRig = createThirdPersonCamera(physics, window.innerWidth, window.innerHeight);
  const sound = createSoundSystem();
  const economy = createEconomySystem();
  const quickJob = createQuickJobSystem();
  const missions = createMissionRunner();

  const totalBuildings = worldHandles.getBuildingCount() + mallAndShops.getTotalBuildingCount();
  console.info(
    `[Valley Courier] Loaded ${totalBuildings} buildings (${mallAndShops.getShopCount()} shops + Valley Mall), ${mallAndShops.getShopkeeperCount()} shopkeepers, ${worldHandles.getBridgeCount()} arched bridges, ${worldHandles.getFountainCount()} fountains, ${worldHandles.getStreetLightCount()} street lights, ${worldHandles.getStudentCount()} school students, ${worldHandles.getAnimalCount()} farm animals, ${vehicles.length} vehicles, ${npcs.getCount()} NPCs, ${missions.getAllMissions().length} missions.`,
  );

  const input = createInputController(
    canvas,
    (locked) => {
      hud.setPointerLocked(locked);
    },
    () => {
      sound.unlock();
    },
  );

  hud.bindTouchControls(input.setVirtualKey, input.triggerVirtualAction);

  let mode: PlayMode = 'on-foot';
  let timeOfDay: TimeOfDay = 'day';
  let activeVehicle: VehicleController | null = null;
  let nearbyVehicleForPrompt: VehicleController | null = null;
  let outOfFuelNotifiedFor: string | null = null;
  const ownedMallItems = new Set<string>();
  const focusPoint = new THREE.Vector3();
  let accumulator = 0;
  let bufferedJump = false;
  let lastTime = performance.now();

  function buildCurrentSave(): SaveData {
    const snap = economy.getSnapshot();
    const vehicleFuels: Record<string, number> = {};
    for (const v of vehicles) {
      vehicleFuels[v.spec.id] = v.getFuelLiters();
    }
    return {
      version: 1,
      completedMissionIds: [...missions.getCompletedIds()],
      money: snap.money,
      foodCount: snap.foodCount,
      vehicleFuels,
      gender: player.getGender(),
      ownedItems: [...ownedMallItems],
      timeOfDay,
    };
  }

  function persistSave(): void {
    saveGame(buildCurrentSave());
  }

  function applySave(data: SaveData): void {
    economy.setMoney(data.money);
    economy.setFoodCount(data.foodCount);
    missions.setCompletedIds(data.completedMissionIds);
    player.setGender(data.gender);
    timeOfDay = data.timeOfDay;
    ownedMallItems.clear();
    for (const id of data.ownedItems) {
      ownedMallItems.add(id);
    }
    for (const v of vehicles) {
      const savedFuel = data.vehicleFuels[v.spec.id];
      if (savedFuel !== undefined) {
        v.setFuelLiters(savedFuel);
      }
    }
  }

  const initialSave = loadGame();
  if (initialSave !== null) {
    applySave(initialSave);
    hud.setPickerOpen(false);
    hud.showNotice(
      `Welcome back! Loaded save (${initialSave.completedMissionIds.length}/50 missions, $${initialSave.money}).`,
    );
  } else {
    hud.setPickerOpen(true);
  }

  hud.bindCharacterPicker((gender: CharacterGender) => {
    sound.unlock();
    sound.playCollect();
    player.setGender(gender);
    hud.setPickerOpen(false);
    persistSave();
    hud.showNotice(`Playing as ${gender === 'female' ? 'Female' : 'Male'} Courier!`);
  });

  hud.bindSaveControls({
    onSave: () => {
      persistSave();
      sound.playCollect();
      hud.showNotice('Game saved to browser storage!');
    },
    onLoad: () => {
      const loaded = loadGame();
      if (loaded === null) {
        sound.playError();
        hud.showNotice('No saved game found yet.', true);
        return;
      }
      applySave(loaded);
      refreshMissionBoard();
      sound.playPurchase();
      hud.showNotice(
        `Loaded save: ${loaded.completedMissionIds.length}/50 missions, $${loaded.money}.`,
      );
    },
    onReset: () => {
      clearSave();
      economy.setMoney(ECONOMY_CONFIG.startingMoney);
      economy.setFoodCount(ECONOMY_CONFIG.startingFoodCount);
      missions.setCompletedIds([]);
      ownedMallItems.clear();
      timeOfDay = 'day';
      for (const v of vehicles) {
        v.setFuelLiters(v.spec.startingFuelLiters);
      }
      player.resetToSpawn();
      mode = 'on-foot';
      activeVehicle = null;
      syncPlayerMeshVisibility();
      refreshMissionBoard();
      sound.playMissionFail();
      hud.showNotice('Progress reset to a fresh Valley Courier run.');
    },
  });

  function openMallStore(): void {
    input.releaseLookLock();
    const render = (): void => {
      hud.renderMall(MALL_ITEMS, ownedMallItems, economy.getSnapshot().money, (item: MallItemSpec) => {
        if (!item.consumable && ownedMallItems.has(item.id)) {
          return;
        }
        const paid = economy.trySpendMoney(item.price, item.name);
        if (!paid.ok) {
          sound.playError();
          hud.showNotice(paid.message, true);
          return;
        }
        if (item.id === 'food-pack') {
          economy.setFoodCount(economy.getFoodCount() + 2);
        } else {
          ownedMallItems.add(item.id);
        }
        sound.playPurchase();
        persistSave();
        hud.showNotice(`Bought ${item.name} from Valley Mall!`);
        render();
      });
    };
    render();
    hud.setMallOpen(true);
  }

  function syncJobMarkers(): void {
    const dest = quickJob.getActiveDestination();
    worldHandles.setJobMarkers(dest === null, dest === null ? null : dest.position);
  }

  function syncPlayerMeshVisibility(): void {
    const isTpp = cameraRig.getViewMode() === 'TPP';
    if (mode === 'driving' && activeVehicle !== null) {
      player.setVisible(false);
      if (activeVehicle.spec.kind === 'scooter' && isTpp) {
        player.setMeshVisible(true);
      }
    } else {
      player.setVisible(true);
      player.setMeshVisible(isTpp);
    }
  }

  function syncDeliveryBag(): void {
    const carriedCargo = missions.getCarriedCargoKind();
    player.setCarryingBag(quickJob.isActive() || missions.isCarryingParcel());
    player.setCargoVisual(mode === 'on-foot' ? carriedCargo : null);
    for (const v of vehicles) {
      v.setCargoVisual(mode === 'driving' && v === activeVehicle ? carriedCargo : null);
    }
  }

  function findVehicleToRefuel(): VehicleController | null {
    if (mode === 'driving' && activeVehicle !== null) {
      return activeVehicle;
    }
    const fuelPos = INTERACT_ZONES.fuelStation.position;
    let best: VehicleController | null = null;
    let bestDist = 14;
    for (const v of vehicles) {
      const dist = distanceXZ(fuelPos, v.getPosition());
      if (dist <= bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    return best;
  }

  function refreshMissionBoard(): void {
    const active = missions.getActiveMission();
    hud.renderMissionBoard(
      missions.getAllMissions(),
      missions.getCompletedIds(),
      missions.getNextUnlockedId(),
      active === null ? null : active.id,
      (missionId) => {
        const started = missions.startMission(missionId);
        sound.playCollect();
        hud.setBoardOpen(false);
        const req = getRequiredVehicleLabel(started.cargoWeightKg);
        hud.showNotice(
          `M${started.id}: ${started.title} — ${CARGO_LABELS[started.cargoKind]} (${started.cargoWeightKg} kg · ${req})`,
        );
      },
      () => {
        missions.cancelMission();
        sound.playMissionFail();
        hud.setBoardOpen(false);
        hud.showNotice('Active mission cancelled.');
      },
      () => {
        hud.setBoardOpen(false);
        input.releaseLookLock();
        hud.setPickerOpen(true);
      },
    );
  }

  function toggleMissionBoard(): void {
    if (hud.isPickerOpen() || hud.isMallOpen()) {
      return;
    }
    if (hud.isBoardOpen()) {
      hud.setBoardOpen(false);
      return;
    }
    input.releaseLookLock();
    refreshMissionBoard();
    hud.setBoardOpen(true);
  }

  function handleMissionEvents(events: MissionStepEvents): void {
    if (events.collectedItem) {
      sound.playCollect();
      hud.showNotice('Parcel collected in delivery bag!');
    } else if (events.stageAdvanced) {
      const npc = npcs.triggerWaveNear(getActiveActorPos(), 16);
      if (npc !== null) {
        sound.playNpcThanks();
        hud.showNotice(`${npc.name} (${npc.role}) received it — next objective active!`);
      } else {
        sound.playPurchase();
        hud.showNotice('Objective updated — follow the beacon!');
      }
    }

    if (events.completedMission !== null) {
      const done = events.completedMission;
      const npc = npcs.triggerWaveNear(getActiveActorPos(), 18);
      economy.addMoney(done.reward);
      persistSave();
      sound.playMissionComplete();
      const recipientNote = npc !== null ? ` Delivered to ${npc.name} (${npc.role}).` : '';
      if (events.gameComplete) {
        hud.showBanner(
          'Valley Courier Complete! (50 / 50)',
          `You completed The Great Delivery and earned +$${done.reward}! Final balance: $${Math.floor(economy.getSnapshot().money)}.`,
          true,
          9000,
        );
      } else {
        hud.showBanner(
          `Mission ${done.id} Complete!`,
          `${done.title}${recipientNote} Earned +$${done.reward}. Press M for the next mission.`,
          true,
          3600,
        );
      }
    }

    if (events.failedMission !== null) {
      sound.playMissionFail();
      hud.showBanner(
        `Mission ${events.failedMission.mission.id} Failed`,
        `${events.failedMission.reason} Press M to retry.`,
        false,
        3800,
      );
    }
  }

  function getActiveActorPos(): Vec3 {
    if (mode === 'driving' && activeVehicle !== null) {
      return activeVehicle.getPosition();
    }
    return player.getPosition();
  }

  function findClosestVehicle(pos: Vec3): { vehicle: VehicleController; dist: number } | null {
    let best: { vehicle: VehicleController; dist: number } | null = null;
    for (const v of vehicles) {
      const dist = distanceXZ(pos, v.getPosition());
      if (dist <= VEHICLE_ENTER_RADIUS && (best === null || dist < best.dist)) {
        best = { vehicle: v, dist };
      }
    }
    return best;
  }

  function findActivePrompt(): InteractPrompt | null {
    nearbyVehicleForPrompt = null;
    const actorPos = getActiveActorPos();
    const missionPrompt = missions.getInteractPrompt(
      actorPos,
      mode,
      activeVehicle === null ? null : activeVehicle.spec,
    );
    if (missionPrompt !== null) {
      return missionPrompt;
    }

    if (mallAndShops.isNearMallEntry(actorPos) && mode === 'on-foot') {
      return { kind: 'mall-entry', label: 'Enter Valley Mall Store' };
    }

    if (raceSystem.isNearEntry(actorPos) && !raceSystem.isActive()) {
      return {
        kind: 'race-entry',
        label: `Enter Grand Prix ($${RACE_CONFIG.entryFee} · Win $${RACE_CONFIG.prizes[0]})`,
      };
    }

    if (football.isNearEntry(actorPos) && mode === 'on-foot') {
      return {
        kind: 'football-entry',
        label: football.isActive() ? 'Leave Football Match' : 'Play Football Match (2v2 vs NPCs)',
      };
    }

    if (mode === 'driving' && activeVehicle !== null) {
      const nearFuel =
        distanceXZ(actorPos, INTERACT_ZONES.fuelStation.position) <=
        INTERACT_ZONES.fuelStation.radius;
      const stopped = Math.abs(activeVehicle.getSpeedMps()) < 1.8;
      const canRefuel =
        activeVehicle.getFuelLiters() < activeVehicle.getMaxFuelLiters() - 0.5 &&
        economy.getSnapshot().money >= ECONOMY_CONFIG.fuelPackCost;

      if (nearFuel && stopped && canRefuel) {
        return {
          kind: 'fuel-station',
          label: `Refuel ${activeVehicle.spec.label} (+${ECONOMY_CONFIG.fuelPackLiters} L · $${ECONOMY_CONFIG.fuelPackCost})`,
        };
      }
      return { kind: 'vehicle', label: `Exit ${activeVehicle.spec.label}` };
    }

    const candidates: Array<{ dist: number; prompt: InteractPrompt }> = [];

    const dest = quickJob.getActiveDestination();
    if (dest !== null) {
      const dist = distanceXZ(actorPos, dest.position);
      if (dist <= dest.radius) {
        candidates.push({
          dist,
          prompt: {
            kind: 'job-dropoff',
            label: `Deliver Parcel (+$${ECONOMY_CONFIG.quickJobPay})`,
          },
        });
      }
    } else {
      const dist = distanceXZ(actorPos, INTERACT_ZONES.quickJobPickup.position);
      if (dist <= INTERACT_ZONES.quickJobPickup.radius) {
        candidates.push({
          dist,
          prompt: {
            kind: 'job-pickup',
            label: `Pick Up Delivery Bag ($${ECONOMY_CONFIG.quickJobPay})`,
          },
        });
      }
    }

    const closestVehicle = findClosestVehicle(actorPos);
    if (closestVehicle !== null) {
      nearbyVehicleForPrompt = closestVehicle.vehicle;
      candidates.push({
        dist: closestVehicle.dist,
        prompt: { kind: 'vehicle', label: `Enter ${closestVehicle.vehicle.spec.label}` },
      });
    }

    const fuelDist = distanceXZ(actorPos, INTERACT_ZONES.fuelStation.position);
    if (fuelDist <= INTERACT_ZONES.fuelStation.radius) {
      const target = findVehicleToRefuel();
      candidates.push({
        dist: fuelDist,
        prompt: {
          kind: 'fuel-station',
          label:
            target !== null
              ? `Refuel ${target.spec.label} (+${ECONOMY_CONFIG.fuelPackLiters} L · $${ECONOMY_CONFIG.fuelPackCost})`
              : 'Bring a vehicle to refuel',
        },
      });
    }

    const shopDist = distanceXZ(actorPos, INTERACT_ZONES.foodShop.position);
    if (shopDist <= INTERACT_ZONES.foodShop.radius) {
      candidates.push({
        dist: shopDist,
        prompt: {
          kind: 'food-shop',
          label: `Buy Food ($${ECONOMY_CONFIG.foodItemCost})`,
        },
      });
    }

    const houseDist = distanceXZ(actorPos, INTERACT_ZONES.houseEat.position);
    if (houseDist <= INTERACT_ZONES.houseEat.radius) {
      candidates.push({
        dist: houseDist,
        prompt: {
          kind: 'house-eat',
          label: 'Eat Meal at Home',
        },
      });
    }

    const clinicDist = distanceXZ(actorPos, INTERACT_ZONES.clinic.position);
    if (clinicDist <= INTERACT_ZONES.clinic.radius) {
      candidates.push({
        dist: clinicDist,
        prompt: { kind: 'clinic', label: 'Talk to Dr. Maya (Clinic)' },
      });
    }

    const shopNpc = mallAndShops.getNearestShopNpc(actorPos);
    if (shopNpc !== null) {
      candidates.push({
        dist: 3.0,
        prompt: { kind: 'shop-npc', label: `Talk to ${shopNpc.name} (${shopNpc.shop})` },
      });
    }

    if (candidates.length === 0) {
      return null;
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const closest = candidates[0];
    if (closest === undefined) {
      throw new Error('Unexpected empty interact candidate list');
    }
    return closest.prompt;
  }

  function handleInteract(prompt: InteractPrompt | null): void {
    if (prompt === null) {
      return;
    }

    if (prompt.kind === 'mall-entry') {
      openMallStore();
      return;
    }

    if (prompt.kind === 'shop-npc') {
      const info = mallAndShops.triggerShopkeeperWave(getActiveActorPos());
      if (info !== null) {
        sound.playNpcThanks();
        hud.showNotice(`${info.name} (${info.shop}): "${info.greeting}"`);
      }
      return;
    }

    if (prompt.kind === 'mission-target') {
      const ev = missions.interactIfReady(
        getActiveActorPos(),
        mode,
        activeVehicle === null ? null : activeVehicle.spec,
      );
      if (ev !== null) {
        handleMissionEvents(ev);
      } else {
        sound.playError();
        hud.showNotice(prompt.label, true);
      }
      return;
    }

    if (prompt.kind === 'race-entry') {
      if (missions.getActiveMission() !== null) {
        sound.playError();
        hud.showNotice('Finish or cancel your active mission first to race.', true);
        return;
      }
      const paid = economy.trySpendMoney(RACE_CONFIG.entryFee, 'Grand Prix race entry');
      if (!paid.ok) {
        sound.playError();
        hud.showNotice(paid.message, true);
        return;
      }
      const gtCar = vehicles.find((v) => v.spec.kind === 'gt');
      const racer = activeVehicle ?? gtCar ?? vehicles[0];
      if (racer === undefined) {
        throw new Error('No vehicles available for race');
      }
      activeVehicle = racer;
      mode = 'driving';
      const grid = raceSystem.getStartGridPosition();
      racer.teleportTo(grid.position, grid.yaw);
      cameraRig.setYaw(grid.yaw + Math.PI);
      syncPlayerMeshVisibility();
      raceSystem.startRace();
      persistSave();
      sound.playPurchase();
      hud.showNotice(`Paid $${RACE_CONFIG.entryFee} — unlimited race fuel! 3 laps vs Kai, Zara & Ben!`);
      return;
    }

    if (prompt.kind === 'football-entry') {
      if (football.isActive()) {
        football.endMatch();
        hud.showNotice('Left the football match.');
      } else {
        football.startMatch();
        player.teleportTo({
          x: STADIUM_CONFIG.center.x + 6,
          y: 0.1,
          z: STADIUM_CONFIG.center.z,
        });
        sound.playRaceGo();
        hud.showNotice('Match ON! Space to kick, 1–4 for famous celebrations!');
      }
      return;
    }

    if (prompt.kind === 'vehicle') {
      sound.playDoor();
      if (mode === 'on-foot') {
        const target = nearbyVehicleForPrompt;
        if (target === null) {
          return;
        }
        activeVehicle = target;
        mode = 'driving';
        outOfFuelNotifiedFor = null;
        syncPlayerMeshVisibility();
        if (cameraRig.getViewMode() === 'FPP') {
          cameraRig.setYaw(activeVehicle.getHeadingYaw() + Math.PI);
        }
        const fuel = Math.round(activeVehicle.getFuelLiters());
        hud.showNotice(
          fuel > 0
            ? `Driving ${activeVehicle.spec.label} (${fuel}/${activeVehicle.getMaxFuelLiters()} L fuel).`
            : `${activeVehicle.spec.label} tank is empty! Refuel at Valley Fuel.`,
          fuel <= 0,
        );
      } else if (activeVehicle !== null) {
        if (raceSystem.isActive()) {
          raceSystem.cancelRace();
          hud.showNotice('Race cancelled.');
        }
        player.teleportTo(activeVehicle.getExitPoint());
        activeVehicle = null;
        mode = 'on-foot';
        syncPlayerMeshVisibility();
      }
      return;
    }

    if (prompt.kind === 'fuel-station') {
      const target = findVehicleToRefuel();
      if (target === null) {
        sound.playError();
        hud.showNotice('Park a vehicle near the pump to refuel it.', true);
        return;
      }
      if (target.getFuelLiters() >= target.getMaxFuelLiters() - 0.1) {
        sound.playError();
        hud.showNotice(`${target.spec.label} tank is already full.`, true);
        return;
      }
      const paid = economy.trySpendMoney(ECONOMY_CONFIG.fuelPackCost, 'fuel');
      if (!paid.ok) {
        sound.playError();
        hud.showNotice(paid.message, true);
        return;
      }
      const added = Math.round(target.refuel(ECONOMY_CONFIG.fuelPackLiters));
      outOfFuelNotifiedFor = null;
      sound.playFuelPump();
      const npc = npcs.triggerWaveNear(getActiveActorPos(), 16);
      const byWho = npc !== null ? ` (${npc.name} refueled it)` : '';
      handleMissionEvents(missions.notifyAction('buy-fuel'));
      persistSave();
      hud.showNotice(
        `Refueled ${target.spec.label} +${added} L for $${ECONOMY_CONFIG.fuelPackCost}${byWho}.`,
        false,
      );
      return;
    }

    if (prompt.kind === 'food-shop') {
      const result = economy.buyFood();
      if (result.ok) {
        sound.playPurchase();
        const npc = npcs.triggerWaveNear(getActiveActorPos(), 14);
        const byWho = npc !== null ? ` from ${npc.name}` : '';
        handleMissionEvents(missions.notifyAction('buy-food'));
        persistSave();
        hud.showNotice(`${result.message}${byWho}`, false);
      } else {
        sound.playError();
        hud.showNotice(result.message, true);
      }
      return;
    }

    if (prompt.kind === 'house-eat') {
      const result = economy.consumeFood();
      if (result.ok) {
        sound.playCollect();
        handleMissionEvents(missions.notifyAction('eat-food'));
        persistSave();
      } else {
        sound.playError();
      }
      hud.showNotice(result.message, !result.ok);
      return;
    }

    if (prompt.kind === 'job-pickup') {
      const stop = quickJob.startJob();
      syncJobMarkers();
      sound.playCollect();
      hud.showNotice(`Delivery bag packed! Bring parcel on foot to ${stop.name} (+$${ECONOMY_CONFIG.quickJobPay}).`);
      return;
    }

    if (prompt.kind === 'job-dropoff') {
      const pay = quickJob.completeJob();
      economy.addMoney(pay);
      syncJobMarkers();
      persistSave();
      const npc = npcs.triggerWaveNear(getActiveActorPos(), 16);
      sound.playNpcThanks();
      sound.playMissionComplete();
      const who = npc !== null ? ` ${npc.name} says thanks!` : '';
      hud.showNotice(`Delivery complete!${who} Earned +$${pay}.`);
      return;
    }

    if (prompt.kind === 'clinic') {
      const npc = npcs.triggerWaveNear(getActiveActorPos(), 14);
      sound.playNpcThanks();
      hud.showNotice(
        npc !== null
          ? `${npc.name}: "Check Mission Board (M) for clinic deliveries!"`
          : 'Valley Clinic — check Mission Board (M) for clinic deliveries.',
      );
    }
  }

  function onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    cameraRig.resize(width, height);
  }

  window.addEventListener('resize', onResize);
  syncJobMarkers();
  syncPlayerMeshVisibility();

  function tick(now: number): void {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const clampedDt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DELTA);
    accumulator += clampedDt;

    const frameInput = input.sample();
    if (frameInput.muteTogglePressed) {
      const muted = sound.toggleMute();
      hud.showNotice(muted ? 'Sound muted (N to unmute)' : 'Sound enabled');
    }
    if (frameInput.timeTogglePressed) {
      timeOfDay = nextTimeOfDay(timeOfDay);
      persistSave();
      const label = timeOfDay === 'sunset' ? 'Sunset' : timeOfDay === 'night' ? 'Night (Lights ON)' : 'Day';
      hud.showNotice(`Time: ${label}`);
    }
    if (frameInput.missionBoardPressed) {
      toggleMissionBoard();
    }
    if (frameInput.cameraTogglePressed && !hud.isPickerOpen() && !hud.isMallOpen()) {
      const nextView = cameraRig.toggleViewMode();
      if (nextView === 'FPP' && mode === 'driving' && activeVehicle !== null) {
        cameraRig.setYaw(activeVehicle.getHeadingYaw() + Math.PI);
      }
      syncPlayerMeshVisibility();
      hud.showNotice(`Camera: ${nextView}`);
    }

    const paused = hud.isBoardOpen() || hud.isPickerOpen() || hud.isMallOpen();
    if (!paused) {
      if (frameInput.celebrationPressed !== null && mode === 'on-foot') {
        player.playCelebration(frameInput.celebrationPressed, 2.8);
        sound.playGoalCheer();
        const label = player.getActiveCelebrationLabel();
        if (label !== null) {
          hud.showNotice(label);
        }
      }
      if (frameInput.jumpPressed) {
        if (
          mode === 'on-foot' &&
          football.isInsideStadium(player.getPosition()) &&
          football.kickBall(player.getPosition(), cameraRig.getYaw())
        ) {
          sound.playKick();
        } else {
          bufferedJump = true;
        }
      }
      if (frameInput.interactPressed) {
        handleInteract(findActivePrompt());
      }
    }

    while (!paused && accumulator >= FIXED_TIME_STEP) {
      if (mode === 'on-foot') {
        player.update(
          {
            ...frameInput,
            jumpPressed: bufferedJump,
            interactPressed: false,
            lookDeltaX: 0,
            lookDeltaY: 0,
          },
          cameraRig.getYaw(),
          FIXED_TIME_STEP,
        );
        if (player.consumeJumpTriggered()) {
          sound.playJump();
        }
        const snap = player.getSnapshot();
        sound.updateFootsteps(
          snap.horizontalSpeed > 0.6,
          snap.motionState === 'Running',
          snap.grounded,
          FIXED_TIME_STEP,
        );
        sound.updateEngine(false, 0, false, false, null);
        sound.updateHorn(false, null);
      } else if (activeVehicle !== null) {
        const allowDrive = raceSystem.canPlayerMove();
        const racingNow = raceSystem.isActive();
        const vehicleResult = activeVehicle.update(
          {
            ...frameInput,
            forward: allowDrive ? frameInput.forward : 0,
            right: allowDrive ? frameInput.right : 0,
            jumpPressed: false,
            interactPressed: false,
            lookDeltaX: 0,
            lookDeltaY: 0,
          },
          racingNow,
          FIXED_TIME_STEP,
        );
        if (cameraRig.getViewMode() === 'FPP') {
          cameraRig.setYaw(cameraRig.getYaw() + vehicleResult.yawDelta);
        }
        const hasFuel = racingNow || activeVehicle.getFuelLiters() > 0;
        if (!hasFuel && outOfFuelNotifiedFor !== activeVehicle.spec.id) {
          outOfFuelNotifiedFor = activeVehicle.spec.id;
          sound.playError();
          hud.showNotice(
            `${activeVehicle.spec.label} is out of fuel! Refuel at Valley Fuel or switch vehicles.`,
            true,
          );
        }
        sound.updateFootsteps(false, false, false, FIXED_TIME_STEP);
        sound.updateEngine(
          true,
          activeVehicle.getSpeedMps(),
          frameInput.run && frameInput.forward > 0,
          hasFuel,
          activeVehicle.spec.audio,
        );
        sound.updateHorn(frameInput.hornHeld, activeVehicle.spec.audio);
      }

      stepPhysicsWorld(physics, FIXED_TIME_STEP);

      const raceFinish = raceSystem.update(
        getActiveActorPos(),
        FIXED_TIME_STEP,
        () => sound.playRaceBeep(),
        () => {
          sound.playRaceGo();
          hud.showNotice('GO! GO! GO!');
        },
      );
      if (raceFinish !== null) {
        economy.addMoney(raceFinish.prize);
        persistSave();
        if (raceFinish.rank === 1) {
          sound.playGoalCheer();
        } else {
          sound.playMissionComplete();
        }
        hud.showBanner('Race Complete!', raceFinish.message, raceFinish.rank <= 2, 4800);
      }

      const footballEvent = football.update(
        player.getPosition(),
        player.getActiveCelebrationLabel(),
        FIXED_TIME_STEP,
      );
      if (footballEvent.kicked) {
        sound.playKick();
      }
      if (footballEvent.goalScored === 'player') {
        const celeb = football.getSuggestedCelebration();
        player.playCelebration(celeb, 3.0);
        sound.playGoalCheer();
        hud.showBanner(
          'GOAL!!',
          `${player.getActiveCelebrationLabel() ?? 'Celebrate!'} — press 1–4 anytime!`,
          true,
          2800,
        );
      } else if (footballEvent.goalScored === 'npc') {
        sound.playMissionFail();
        hud.showNotice('NPCs scored! Resetting kickoff...', true);
      }
      if (footballEvent.matchEnded !== null) {
        economy.addMoney(footballEvent.matchEnded.reward);
        persistSave();
        if (footballEvent.matchEnded.won) {
          sound.playGoalCheer();
        } else {
          sound.playMissionComplete();
        }
        hud.showBanner('Full Time!', footballEvent.matchEnded.message, footballEvent.matchEnded.won, 5000);
      }

      const missionEvents = missions.update(
        getActiveActorPos(),
        mode,
        activeVehicle === null ? null : activeVehicle.spec,
        FIXED_TIME_STEP,
      );
      handleMissionEvents(missionEvents);

      bufferedJump = false;
      accumulator -= FIXED_TIME_STEP;
    }

    if (paused) {
      sound.updateEngine(false, 0, false, false, null);
      sound.updateHorn(false, null);
      accumulator = 0;
    }

    syncDeliveryBag();
    const missionVisuals = missions.getVisualOutput();
    worldHandles.setMissionVisuals(missionVisuals);
    const nightFactor = worldHandles.setTimeOfDay(timeOfDay, missionVisuals.atmosphere);
    mallAndShops.setNightIntensity(nightFactor);
    worldHandles.animate(now / 1000);
    mallAndShops.animate(now / 1000, getActiveActorPos());

    const lightsOn = nightFactor > 0.2;
    for (const v of vehicles) {
      v.setHeadlightsOn(lightsOn);
      v.syncVisuals();
    }

    if (mode === 'driving' && activeVehicle !== null && activeVehicle.spec.kind === 'scooter') {
      player.syncOnBike(
        activeVehicle.getSeatPosition(),
        activeVehicle.getHeadingYaw(),
        activeVehicle.getSteerVisual(),
      );
    } else {
      player.syncVisuals(clampedDt);
    }

    npcs.update(getActiveActorPos(), now / 1000, Math.max(clampedDt, 0.001));

    const safeDt = Math.max(clampedDt, 0.001);
    const lookInput = paused ? { ...frameInput, lookDeltaX: 0, lookDeltaY: 0 } : frameInput;
    if (cameraRig.getViewMode() === 'FPP') {
      const eye =
        mode === 'driving' && activeVehicle !== null
          ? activeVehicle.getCabEyePosition()
          : player.getEyePosition();
      cameraRig.updateFirstPerson(lookInput, eye, safeDt);
    } else {
      const activeFocus =
        mode === 'driving' && activeVehicle !== null
          ? activeVehicle.getFocusPoint(focusPoint)
          : player.getFocusPoint(focusPoint);
      const excludeCollider =
        mode === 'driving' && activeVehicle !== null
          ? activeVehicle.getCollider()
          : player.getCollider();
      const armDistance =
        mode === 'driving' && activeVehicle !== null
          ? activeVehicle.spec.cameraDistance
          : FOOT_CAMERA_DISTANCE;
      cameraRig.updateThirdPerson(
        lookInput,
        { x: activeFocus.x, y: activeFocus.y, z: activeFocus.z },
        excludeCollider,
        armDistance,
        safeDt,
      );
    }

    const playerSnap = player.getSnapshot();
    const actorPos = getActiveActorPos();
    const speedLabel =
      mode === 'driving' && activeVehicle !== null
        ? `${Math.abs(activeVehicle.getSpeedMps() * 3.6).toFixed(0)} km/h`
        : `${playerSnap.horizontalSpeed.toFixed(1)} m/s`;
    const stateLabel =
      mode === 'driving' && activeVehicle !== null
        ? !raceSystem.isActive() && activeVehicle.getFuelLiters() <= 0
          ? 'No Fuel'
          : 'Driving'
        : playerSnap.motionState;

    const vehicleFuel: VehicleFuelHud | null =
      mode === 'driving' && activeVehicle !== null
        ? {
            label: activeVehicle.spec.label,
            liters: activeVehicle.getFuelLiters(),
            maxLiters: activeVehicle.getMaxFuelLiters(),
            racingUnlimited: raceSystem.isActive(),
          }
        : null;

    const nextId = missions.getNextUnlockedId();
    const nextMission = missions.getAllMissions().find((m) => m.id === nextId) ?? null;

    hud.update(
      {
        mode,
        activeVehicleLabel: activeVehicle === null ? null : activeVehicle.spec.label,
        vehicleFuel,
        gender: player.getGender(),
        carryingBag: quickJob.isActive() || missions.isCarryingParcel(),
        cameraMode: cameraRig.getViewMode(),
        timeOfDay,
        muted: sound.isMuted(),
        position: actorPos,
        speedLabel,
        stateLabel,
        economy: economy.getSnapshot(),
        completedCount: missions.getCompletedIds().size,
        totalMissions: missions.getAllMissions().length,
        missionHud: missions.getHudInfo(actorPos, cameraRig.getYaw()),
        raceHud: raceSystem.getHudInfo(actorPos),
        footballHud: football.getHudInfo(player.getActiveCelebrationLabel()),
        jobStatus: quickJob.getStatusLabel(),
        interactPrompt: paused ? null : findActivePrompt(),
      },
      nextMission,
    );

    renderer.render(scene, cameraRig.camera);
    window.requestAnimationFrame(tick);
  }

  player.syncVisuals(FIXED_TIME_STEP);
  const startNightFactor = worldHandles.setTimeOfDay(timeOfDay, 'day');
  mallAndShops.setNightIntensity(startNightFactor);
  for (const v of vehicles) {
    v.setHeadlightsOn(startNightFactor > 0.2);
    v.syncVisuals();
  }
  player.getFocusPoint(focusPoint);
  cameraRig.updateThirdPerson(
    input.sample(),
    { x: focusPoint.x, y: focusPoint.y, z: focusPoint.z },
    player.getCollider(),
    FOOT_CAMERA_DISTANCE,
    FIXED_TIME_STEP,
  );
  renderer.render(scene, cameraRig.camera);

  window.requestAnimationFrame(tick);
}

startGame().catch((error: unknown) => {
  console.error(error);
  renderFatalError(error);
});

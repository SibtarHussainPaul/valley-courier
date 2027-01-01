import type { MissionDefinition } from '../missions/objectiveTypes';
import type { CharacterGender, HudSnapshot, TimeOfDay } from '../types/state';
import { getRequiredVehicleLabel } from '../vehicle/cargoCapacity';
import { CARGO_LABELS } from '../world/cargoShapes';
import type { MallItemSpec } from '../world/mallAndShops';

export interface HudView {
  readonly update: (snapshot: HudSnapshot, nextUnlockedMission: MissionDefinition | null) => void;
  readonly setPointerLocked: (locked: boolean) => void;
  readonly showNotice: (message: string, isError?: boolean) => void;
  readonly showBanner: (title: string, detail: string, isSuccess: boolean, durationMs?: number) => void;
  readonly isPickerOpen: () => boolean;
  readonly setPickerOpen: (open: boolean) => void;
  readonly bindCharacterPicker: (onPick: (gender: CharacterGender) => void) => void;
  readonly isMallOpen: () => boolean;
  readonly setMallOpen: (open: boolean) => void;
  readonly renderMall: (
    items: readonly MallItemSpec[],
    ownedIds: ReadonlySet<string>,
    money: number,
    onBuy: (item: MallItemSpec) => void,
  ) => void;
  readonly isBoardOpen: () => boolean;
  readonly setBoardOpen: (open: boolean) => void;
  readonly bindSaveControls: (handlers: {
    readonly onSave: () => void;
    readonly onLoad: () => void;
    readonly onReset: () => void;
  }) => void;
  readonly bindTouchControls: (
    onKey: (code: string, down: boolean) => void,
    onAction: (code: string) => void,
  ) => void;
  readonly renderMissionBoard: (
    missions: readonly MissionDefinition[],
    completedIds: ReadonlySet<number>,
    nextUnlockedId: number,
    activeId: number | null,
    onStartMission: (missionId: number) => void,
    onCancelMission: () => void,
    onSwitchCharacter: () => void,
  ) => void;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatTimeOfDay(tod: TimeOfDay): string {
  if (tod === 'sunset') return 'Sunset';
  if (tod === 'night') return 'Night';
  return 'Day';
}

export function createHudView(): HudView {
  const moneyEl = requireElement<HTMLElement>('stat-money');
  const foodEl = requireElement<HTMLElement>('stat-food');
  const fuelEl = requireElement<HTMLElement>('stat-fuel');
  const fuelBarEl = requireElement<HTMLElement>('bar-fuel');
  const timeEl = requireElement<HTMLElement>('stat-time');
  const genderEl = requireElement<HTMLElement>('stat-gender');
  const bagEl = requireElement<HTMLElement>('stat-bag');
  const viewEl = requireElement<HTMLElement>('stat-view');
  const soundEl = requireElement<HTMLElement>('stat-sound');
  const posEl = requireElement<HTMLElement>('stat-pos');
  const speedEl = requireElement<HTMLElement>('stat-speed');
  const stateEl = requireElement<HTMLElement>('stat-state');
  const jobEl = requireElement<HTMLElement>('stat-job');

  const missionTierEl = requireElement<HTMLElement>('mission-tier');
  const missionProgressEl = requireElement<HTMLElement>('mission-progress');
  const missionTimerEl = requireElement<HTMLElement>('mission-timer');
  const missionTitleEl = requireElement<HTMLElement>('mission-title');
  const missionCargoEl = requireElement<HTMLElement>('mission-cargo');
  const missionCompassEl = requireElement<HTMLElement>('mission-compass');
  const missionObjectiveEl = requireElement<HTMLElement>('mission-objective');
  const missionDistEl = requireElement<HTMLElement>('mission-dist');
  const missionWarningEl = requireElement<HTMLElement>('mission-warning');

  const sportHudEl = requireElement<HTMLElement>('sport-hud');
  const sportTitleEl = requireElement<HTMLElement>('sport-title');
  const sportMainEl = requireElement<HTMLElement>('sport-main');
  const sportSubEl = requireElement<HTMLElement>('sport-sub');

  const hintMoveEl = requireElement<HTMLElement>('hint-move');
  const hintShiftEl = requireElement<HTMLElement>('hint-shift');
  const hintSpaceEl = requireElement<HTMLElement>('hint-space');
  const hintHornWrapEl = requireElement<HTMLElement>('hint-horn-wrap');

  const interactPromptEl = requireElement<HTMLElement>('interact-prompt');
  const interactLabelEl = requireElement<HTMLElement>('interact-label');
  const promptEl = requireElement<HTMLElement>('center-prompt');
  const toastEl = requireElement<HTMLElement>('interact-toast');

  const pickerEl = requireElement<HTMLElement>('character-picker');
  const pickMaleBtn = requireElement<HTMLButtonElement>('pick-male-btn');
  const pickFemaleBtn = requireElement<HTMLButtonElement>('pick-female-btn');

  const mallEl = requireElement<HTMLElement>('mall-modal');
  const mallBalanceEl = requireElement<HTMLElement>('mall-balance');
  const mallListEl = requireElement<HTMLElement>('mall-list');
  const mallCloseBtn = requireElement<HTMLButtonElement>('mall-close-btn');

  const boardEl = requireElement<HTMLElement>('mission-board');
  const boardSummaryEl = requireElement<HTMLElement>('board-summary');
  const boardListEl = requireElement<HTMLElement>('board-list');
  const boardSaveBtn = requireElement<HTMLButtonElement>('board-save-btn');
  const boardLoadBtn = requireElement<HTMLButtonElement>('board-load-btn');
  const boardResetBtn = requireElement<HTMLButtonElement>('board-reset-btn');
  const boardGenderBtn = requireElement<HTMLButtonElement>('board-gender-btn');
  const boardCancelBtn = requireElement<HTMLButtonElement>('board-cancel-btn');
  const boardCloseBtn = requireElement<HTMLButtonElement>('board-close-btn');

  const bannerEl = requireElement<HTMLElement>('collapse-banner');
  const bannerTitleEl = requireElement<HTMLElement>('collapse-title');
  const bannerDetailEl = requireElement<HTMLElement>('collapse-detail');

  let toastTimeoutId: number | null = null;
  let bannerTimeoutId: number | null = null;
  let cancelCallback: (() => void) | null = null;
  let switchGenderCallback: (() => void) | null = null;

  mallCloseBtn.addEventListener('click', () => {
    setMallOpen(false);
  });
  mallEl.addEventListener('click', (event) => {
    if (event.target === mallEl) {
      setMallOpen(false);
    }
  });

  boardCloseBtn.addEventListener('click', () => {
    setBoardOpen(false);
  });

  boardCancelBtn.addEventListener('click', () => {
    if (cancelCallback !== null) {
      cancelCallback();
    }
  });

  boardGenderBtn.addEventListener('click', () => {
    if (switchGenderCallback !== null) {
      switchGenderCallback();
    }
  });

  boardEl.addEventListener('click', (event) => {
    if (event.target === boardEl) {
      setBoardOpen(false);
    }
  });

  function bindCharacterPicker(onPick: (gender: CharacterGender) => void): void {
    pickMaleBtn.addEventListener('click', () => {
      onPick('male');
    });
    pickFemaleBtn.addEventListener('click', () => {
      onPick('female');
    });
  }

  function bindSaveControls(handlers: {
    readonly onSave: () => void;
    readonly onLoad: () => void;
    readonly onReset: () => void;
  }): void {
    boardSaveBtn.addEventListener('click', handlers.onSave);
    boardLoadBtn.addEventListener('click', handlers.onLoad);
    boardResetBtn.addEventListener('click', handlers.onReset);
  }

  function bindTouchControls(
    onKey: (code: string, down: boolean) => void,
    onAction: (code: string) => void,
  ): void {
    const keyButtons = document.querySelectorAll<HTMLButtonElement>('#touch-controls [data-key]');
    for (const btn of keyButtons) {
      const code = btn.dataset['key'];
      if (code === undefined) continue;
      const press = (e: Event): void => {
        e.preventDefault();
        btn.classList.add('is-active');
        onKey(code, true);
      };
      const release = (e: Event): void => {
        e.preventDefault();
        btn.classList.remove('is-active');
        onKey(code, false);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }

    const actionButtons = document.querySelectorAll<HTMLButtonElement>('#touch-controls [data-action]');
    for (const btn of actionButtons) {
      const code = btn.dataset['action'];
      if (code === undefined) continue;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('is-active');
        onAction(code);
      });
      const clear = (): void => {
        btn.classList.remove('is-active');
      };
      btn.addEventListener('pointerup', clear);
      btn.addEventListener('pointercancel', clear);
      btn.addEventListener('pointerleave', clear);
    }
  }

  function updateMeter(el: HTMLElement, percent: number): void {
    const clamped = Math.max(0, Math.min(100, percent));
    el.style.width = `${clamped.toFixed(1)}%`;
    el.classList.toggle('is-critical', clamped <= 20);
    el.classList.toggle('is-low', clamped > 20 && clamped <= 40);
  }

  function update(snapshot: HudSnapshot, nextUnlockedMission: MissionDefinition | null): void {
    moneyEl.textContent = `$${Math.floor(snapshot.economy.money)}`;
    foodEl.textContent = `${snapshot.economy.foodCount}`;

    if (snapshot.vehicleFuel === null) {
      fuelEl.textContent = '—';
      updateMeter(fuelBarEl, 0);
    } else if (snapshot.vehicleFuel.racingUnlimited) {
      fuelEl.textContent = '∞ RACE';
      updateMeter(fuelBarEl, 100);
    } else {
      const f = snapshot.vehicleFuel;
      const pct = (f.liters / f.maxLiters) * 100;
      fuelEl.textContent = `${Math.round(f.liters)}/${f.maxLiters}L`;
      updateMeter(fuelBarEl, pct);
    }

    timeEl.textContent = formatTimeOfDay(snapshot.timeOfDay);
    genderEl.textContent = snapshot.gender === 'female' ? 'Female' : 'Male';
    bagEl.textContent = snapshot.carryingBag ? 'Parcel' : 'Ready';
    viewEl.textContent = snapshot.cameraMode;
    soundEl.textContent = snapshot.muted ? 'OFF' : 'ON';
    stateEl.textContent =
      snapshot.mode === 'driving' && snapshot.activeVehicleLabel !== null
        ? snapshot.activeVehicleLabel
        : snapshot.stateLabel;
    speedEl.textContent = snapshot.speedLabel;
    posEl.textContent = `${Math.round(snapshot.position.x)}, ${Math.round(snapshot.position.z)}`;
    jobEl.textContent = snapshot.jobStatus;

    const driving = snapshot.mode === 'driving';
    hintMoveEl.textContent = driving ? 'Drive' : 'Move';
    hintShiftEl.textContent = driving ? 'Boost' : 'Run';
    hintSpaceEl.textContent = driving ? 'Brake' : snapshot.footballHud !== null ? 'Kick' : 'Jump';
    hintHornWrapEl.hidden = !driving;

    if (snapshot.raceHud !== null) {
      const r = snapshot.raceHud;
      sportHudEl.hidden = false;
      sportTitleEl.textContent = 'GRAND PRIX';
      sportMainEl.textContent =
        r.phase === 'countdown'
          ? `START IN ${r.countdownSec}...`
          : `LAP ${r.lap}/${r.totalLaps} · POS ${r.position}/${r.totalRacers}`;
      sportSubEl.textContent = r.phase === 'countdown' ? 'Get ready!' : 'VS Kai · Zara · Ben';
    } else if (snapshot.footballHud !== null) {
      const f = snapshot.footballHud;
      sportHudEl.hidden = false;
      sportTitleEl.textContent = 'STADIUM';
      sportMainEl.textContent = `YOU ${f.playerScore} — ${f.npcScore} NPC`;
      sportSubEl.textContent =
        f.activeCelebration !== null
          ? f.activeCelebration
          : `${formatTime(f.timeRemainingSec)} · Space Kick`;
    } else {
      sportHudEl.hidden = true;
    }

    const m = snapshot.missionHud;
    if (m === null) {
      missionTierEl.textContent = 'MISSIONS';
      missionProgressEl.textContent = `${snapshot.completedCount}/${snapshot.totalMissions}`;
      missionTimerEl.hidden = true;
      missionCargoEl.hidden = true;
      missionCompassEl.hidden = true;
      missionWarningEl.hidden = true;
      missionDistEl.textContent = '';

      if (nextUnlockedMission === null) {
        missionTitleEl.textContent = 'All 50 Missions Complete!';
        missionObjectiveEl.textContent = 'Valley Courier Legend';
      } else {
        missionTitleEl.textContent = `Next: M${nextUnlockedMission.id} ${nextUnlockedMission.title}`;
        missionObjectiveEl.textContent = `Press M to start ($${nextUnlockedMission.reward})`;
        missionCargoEl.textContent = `${CARGO_LABELS[nextUnlockedMission.cargoKind]} · ${nextUnlockedMission.cargoWeightKg} kg · ${getRequiredVehicleLabel(nextUnlockedMission.cargoWeightKg)}`;
        missionCargoEl.hidden = false;
      }
    } else {
      missionTierEl.textContent = m.tierLabel;
      missionProgressEl.textContent = `${m.progressText} · ${snapshot.completedCount}/${snapshot.totalMissions}`;
      missionTitleEl.textContent = m.title;
      missionCargoEl.textContent = m.cargoSummary;
      missionCargoEl.hidden = false;
      missionObjectiveEl.textContent = m.objective;
      missionDistEl.textContent = m.distanceMeters === null ? '' : `${m.distanceMeters} m`;

      if (m.timeRemainingSec === null) {
        missionTimerEl.hidden = true;
      } else {
        missionTimerEl.textContent = formatTime(m.timeRemainingSec);
        missionTimerEl.hidden = false;
      }

      if (m.bearingRad === null) {
        missionCompassEl.hidden = true;
      } else {
        const deg = (-m.bearingRad * 180) / Math.PI;
        missionCompassEl.style.transform = `rotate(${deg.toFixed(0)}deg)`;
        missionCompassEl.hidden = false;
      }

      if (m.warningText === null) {
        missionWarningEl.hidden = true;
      } else {
        missionWarningEl.textContent = m.warningText;
        missionWarningEl.hidden = false;
      }
    }

    if (snapshot.interactPrompt === null) {
      interactPromptEl.hidden = true;
    } else {
      interactLabelEl.textContent = snapshot.interactPrompt.label;
      interactPromptEl.hidden = false;
    }
  }

  function setPointerLocked(locked: boolean): void {
    promptEl.classList.toggle(
      'is-hidden',
      locked || !boardEl.hidden || !pickerEl.hidden || !mallEl.hidden,
    );
  }

  function isPickerOpen(): boolean {
    return !pickerEl.hidden;
  }

  function setPickerOpen(open: boolean): void {
    pickerEl.hidden = !open;
    if (open) {
      promptEl.classList.add('is-hidden');
    } else {
      promptEl.classList.remove('is-hidden');
    }
  }

  function isMallOpen(): boolean {
    return !mallEl.hidden;
  }

  function setMallOpen(open: boolean): void {
    mallEl.hidden = !open;
    if (open) {
      promptEl.classList.add('is-hidden');
    }
  }

  function renderMall(
    items: readonly MallItemSpec[],
    ownedIds: ReadonlySet<string>,
    money: number,
    onBuy: (item: MallItemSpec) => void,
  ): void {
    mallBalanceEl.textContent = `Balance: $${Math.floor(money)}`;
    mallListEl.replaceChildren();

    for (const item of items) {
      const owned = !item.consumable && ownedIds.has(item.id);
      const card = document.createElement('div');
      card.className = owned ? 'mall-item is-owned' : 'mall-item';

      const title = document.createElement('div');
      title.className = 'mall-item-title';
      title.textContent = item.name;

      const desc = document.createElement('div');
      desc.className = 'mall-item-desc';
      desc.textContent = item.description;

      const foot = document.createElement('div');
      foot.className = 'mall-item-foot';

      const price = document.createElement('span');
      price.className = 'mall-item-price';
      price.textContent = `$${item.price}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mall-buy-btn';
      if (owned) {
        btn.textContent = 'Owned';
        btn.disabled = true;
      } else {
        btn.textContent = item.consumable ? 'Buy' : 'Purchase';
        btn.addEventListener('click', () => {
          onBuy(item);
        });
      }

      foot.appendChild(price);
      foot.appendChild(btn);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(foot);
      mallListEl.appendChild(card);
    }
  }

  function isBoardOpen(): boolean {
    return !boardEl.hidden;
  }

  function setBoardOpen(open: boolean): void {
    boardEl.hidden = !open;
    if (open) {
      promptEl.classList.add('is-hidden');
    }
  }

  function renderMissionBoard(
    missions: readonly MissionDefinition[],
    completedIds: ReadonlySet<number>,
    nextUnlockedId: number,
    activeId: number | null,
    onStartMission: (missionId: number) => void,
    onCancelMission: () => void,
    onSwitchCharacter: () => void,
  ): void {
    cancelCallback = onCancelMission;
    switchGenderCallback = onSwitchCharacter;
    boardSummaryEl.textContent = `${completedIds.size} / ${missions.length} completed · Auto-saved locally`;
    boardCancelBtn.hidden = activeId === null;
    boardListEl.replaceChildren();

    let lastTier = '';
    for (const mission of missions) {
      if (mission.tier !== lastTier) {
        lastTier = mission.tier;
        const heading = document.createElement('div');
        heading.className = 'tier-heading';
        heading.textContent = `${mission.tier} Missions`;
        boardListEl.appendChild(heading);
      }

      const done = completedIds.has(mission.id);
      const locked = mission.id > nextUnlockedId;
      const active = mission.id === activeId;

      const row = document.createElement('div');
      row.className = 'mission-row';
      if (done) row.classList.add('is-done');
      if (locked) row.classList.add('is-locked');
      if (active) row.classList.add('is-active');

      const main = document.createElement('div');
      main.className = 'mission-row-main';

      const title = document.createElement('div');
      title.className = 'mission-row-title';
      title.textContent = `${done ? '✓ ' : locked ? '🔒 ' : ''}${mission.id}. ${mission.title}`;

      const meta = document.createElement('div');
      meta.className = 'mission-row-meta';
      const firstStage = mission.stages[0];
      const timerTag = mission.timeLimitSeconds !== undefined ? ` · ${mission.timeLimitSeconds}s` : '';
      const stageSummary = `${mission.stages.length} stage${mission.stages.length === 1 ? '' : 's'}${timerTag}${firstStage !== undefined ? ` · ${firstStage.label}` : ''}`;
      const cargoTag = `${CARGO_LABELS[mission.cargoKind]} (${mission.cargoWeightKg} kg · ${getRequiredVehicleLabel(mission.cargoWeightKg)})`;
      meta.textContent = `$${mission.reward} · ${cargoTag} · ${stageSummary}`;

      main.appendChild(title);
      main.appendChild(meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      if (active) {
        btn.textContent = 'Active';
        btn.disabled = true;
      } else if (locked) {
        btn.textContent = 'Locked';
        btn.disabled = true;
      } else {
        btn.className = 'btn-start';
        btn.textContent = done ? 'Replay' : 'Start';
        btn.addEventListener('click', () => {
          onStartMission(mission.id);
        });
      }

      row.appendChild(main);
      row.appendChild(btn);
      boardListEl.appendChild(row);
    }
  }

  function showNotice(message: string, isError = false): void {
    toastEl.textContent = message;
    toastEl.classList.toggle('is-error', isError);
    toastEl.hidden = false;
    if (toastTimeoutId !== null) {
      window.clearTimeout(toastTimeoutId);
    }
    toastTimeoutId = window.setTimeout(() => {
      toastEl.hidden = true;
      toastTimeoutId = null;
    }, 3000);
  }

  function showBanner(
    title: string,
    detail: string,
    isSuccess: boolean,
    durationMs = 4200,
  ): void {
    bannerTitleEl.textContent = title;
    bannerTitleEl.classList.toggle('is-success', isSuccess);
    bannerDetailEl.textContent = detail;
    bannerEl.hidden = false;
    if (bannerTimeoutId !== null) {
      window.clearTimeout(bannerTimeoutId);
    }
    bannerTimeoutId = window.setTimeout(() => {
      bannerEl.hidden = true;
      bannerTimeoutId = null;
    }, durationMs);
  }

  return {
    update,
    setPointerLocked,
    showNotice,
    showBanner,
    isPickerOpen,
    setPickerOpen,
    bindCharacterPicker,
    isMallOpen,
    setMallOpen,
    renderMall,
    isBoardOpen,
    setBoardOpen,
    bindSaveControls,
    bindTouchControls,
    renderMissionBoard,
  };
}

export function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing required DOM element: #${id}`);
  }
  return element as T;
}

export function renderFatalError(error: unknown): void {
  const existing = document.getElementById('fatal-error');
  if (existing !== null) {
    existing.remove();
  }
  const message = error instanceof Error ? error.message : String(error);
  const banner = document.createElement('div');
  banner.id = 'fatal-error';
  banner.setAttribute('role', 'alert');
  banner.textContent = `Valley Courier failed to start: ${message}`;
  document.body.appendChild(banner);
}

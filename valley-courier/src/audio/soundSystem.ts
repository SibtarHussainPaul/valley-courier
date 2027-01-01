import type { VehicleAudioProfile } from '../types/state';

export interface SoundSystem {
  readonly unlock: () => void;
  readonly isMuted: () => boolean;
  readonly toggleMute: () => boolean;
  readonly updateFootsteps: (moving: boolean, running: boolean, grounded: boolean, dt: number) => void;
  readonly updateEngine: (
    active: boolean,
    speedMps: number,
    boosting: boolean,
    hasFuel: boolean,
    profile: VehicleAudioProfile | null,
  ) => void;
  readonly updateHorn: (playing: boolean, profile: VehicleAudioProfile | null) => void;
  readonly playJump: () => void;
  readonly playDoor: () => void;
  readonly playFuelPump: () => void;
  readonly playPurchase: () => void;
  readonly playCollect: () => void;
  readonly playNpcThanks: () => void;
  readonly playKick: () => void;
  readonly playGoalCheer: () => void;
  readonly playRaceBeep: () => void;
  readonly playRaceGo: () => void;
  readonly playMissionComplete: () => void;
  readonly playMissionFail: () => void;
  readonly playError: () => void;
}

export function createSoundSystem(): SoundSystem {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let engineOscA: OscillatorNode | null = null;
  let engineOscB: OscillatorNode | null = null;
  let engineFilter: BiquadFilterNode | null = null;
  let engineGain: GainNode | null = null;
  let hornOscA: OscillatorNode | null = null;
  let hornOscB: OscillatorNode | null = null;
  let hornGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  let muted = false;
  let footstepTimer = 0;

  function ensureContext(): AudioContext | null {
    if (ctx === null) {
      return null;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  function buildNoiseBuffer(audioCtx: AudioContext): AudioBuffer {
    const length = Math.floor(audioCtx.sampleRate * 0.2);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.3));
    }
    return buffer;
  }

  function unlock(): void {
    if (ctx !== null) {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      return;
    }

    const audioCtx = new AudioContext();
    const master = audioCtx.createGain();
    master.gain.value = muted ? 0 : 0.45;
    master.connect(audioCtx.destination);

    // Continuous configurable vehicle engine synth
    const eFilter = audioCtx.createBiquadFilter();
    eFilter.type = 'lowpass';
    eFilter.frequency.value = 180;
    const eGain = audioCtx.createGain();
    eGain.gain.value = 0;
    const eOscA = audioCtx.createOscillator();
    eOscA.type = 'sawtooth';
    eOscA.frequency.value = 46;
    const eOscB = audioCtx.createOscillator();
    eOscB.type = 'triangle';
    eOscB.frequency.value = 92;
    eOscA.connect(eFilter);
    eOscB.connect(eFilter);
    eFilter.connect(eGain);
    eGain.connect(master);
    eOscA.start();
    eOscB.start();

    // Configurable dual-tone vehicle horn synth
    const hGain = audioCtx.createGain();
    hGain.gain.value = 0;
    const hFilter = audioCtx.createBiquadFilter();
    hFilter.type = 'lowpass';
    hFilter.frequency.value = 1800;
    const hOscA = audioCtx.createOscillator();
    hOscA.type = 'sawtooth';
    hOscA.frequency.value = 392;
    const hOscB = audioCtx.createOscillator();
    hOscB.type = 'sawtooth';
    hOscB.frequency.value = 494;
    hOscA.connect(hFilter);
    hOscB.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(master);
    hOscA.start();
    hOscB.start();

    ctx = audioCtx;
    masterGain = master;
    engineOscA = eOscA;
    engineOscB = eOscB;
    engineFilter = eFilter;
    engineGain = eGain;
    hornOscA = hOscA;
    hornOscB = hOscB;
    hornGain = hGain;
    noiseBuffer = buildNoiseBuffer(audioCtx);
  }

  function toggleMute(): boolean {
    muted = !muted;
    if (masterGain !== null && ctx !== null) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const audioCtx = ensureContext();
    if (audioCtx === null || masterGain === null || muted) {
      return;
    }
    const start = audioCtx.currentTime + delaySec;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playFootstep(running: boolean): void {
    const audioCtx = ensureContext();
    if (audioCtx === null || masterGain === null || noiseBuffer === null || muted) {
      return;
    }
    const now = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = running ? 620 + Math.random() * 160 : 420 + Math.random() * 120;
    filter.Q.value = 1.4;
    const gain = audioCtx.createGain();
    const vol = running ? 0.24 : 0.14;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + 0.1);

    playTone(running ? 115 : 90, 48, 0.07, 'sine', running ? 0.18 : 0.11);
  }

  function updateFootsteps(moving: boolean, running: boolean, grounded: boolean, dt: number): void {
    if (!moving || !grounded) {
      footstepTimer = 0.08;
      return;
    }
    footstepTimer -= dt;
    if (footstepTimer <= 0) {
      playFootstep(running);
      footstepTimer = running ? 0.27 : 0.42;
    }
  }

  function updateEngine(
    active: boolean,
    speedMps: number,
    boosting: boolean,
    hasFuel: boolean,
    profile: VehicleAudioProfile | null,
  ): void {
    const audioCtx = ensureContext();
    if (
      audioCtx === null ||
      engineOscA === null ||
      engineOscB === null ||
      engineFilter === null ||
      engineGain === null
    ) {
      return;
    }
    const now = audioCtx.currentTime;
    if (!active || !hasFuel || profile === null) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    if (engineOscA.type !== profile.oscAType) {
      engineOscA.type = profile.oscAType;
    }
    if (engineOscB.type !== profile.oscBType) {
      engineOscB.type = profile.oscBType;
    }
    const speedRatio = Math.min(1.25, Math.abs(speedMps) / 22);
    const boostAdd = boosting && Math.abs(speedMps) > 1 ? 18 : 0;
    const baseFreq = profile.baseFreq + speedRatio * profile.freqSpan + boostAdd;
    engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineOscB.frequency.setTargetAtTime(baseFreq * profile.harmonicRatio, now, 0.06);
    engineFilter.frequency.setTargetAtTime(
      profile.filterBase + speedRatio * profile.filterSpan + boostAdd * 12,
      now,
      0.06,
    );
    engineGain.gain.setTargetAtTime(profile.volumeBase + speedRatio * 0.12, now, 0.06);
  }

  function updateHorn(playing: boolean, profile: VehicleAudioProfile | null): void {
    const audioCtx = ensureContext();
    if (audioCtx === null || hornGain === null || hornOscA === null || hornOscB === null) {
      return;
    }
    const now = audioCtx.currentTime;
    if (!playing || muted || profile === null) {
      hornGain.gain.setTargetAtTime(0, now, 0.02);
      return;
    }
    if (hornOscA.type !== profile.hornType) {
      hornOscA.type = profile.hornType;
    }
    if (hornOscB.type !== profile.hornType) {
      hornOscB.type = profile.hornType;
    }
    hornOscA.frequency.setTargetAtTime(profile.hornFreqA, now, 0.01);
    hornOscB.frequency.setTargetAtTime(profile.hornFreqB, now, 0.01);
    hornGain.gain.setTargetAtTime(profile.hornVolume, now, 0.02);
  }

  function playJump(): void {
    playTone(170, 320, 0.14, 'triangle', 0.16);
  }

  function playDoor(): void {
    playTone(180, 75, 0.11, 'square', 0.12);
    playTone(120, 60, 0.09, 'triangle', 0.16, 0.06);
  }

  function playFuelPump(): void {
    for (let i = 0; i < 4; i += 1) {
      const start = i * 0.12;
      playTone(140 + i * 18, 220 + i * 24, 0.09, 'sawtooth', 0.14, start);
      playTone(95, 65, 0.08, 'sine', 0.18, start + 0.04);
    }
    playTone(784, 784, 0.22, 'triangle', 0.2, 0.52);
  }

  function playPurchase(): void {
    playTone(660, 660, 0.1, 'triangle', 0.18, 0);
    playTone(988, 988, 0.22, 'triangle', 0.2, 0.09);
  }

  function playCollect(): void {
    playTone(440, 660, 0.11, 'triangle', 0.18, 0);
    playTone(660, 880, 0.16, 'triangle', 0.18, 0.08);
  }

  function playNpcThanks(): void {
    playTone(587, 659, 0.1, 'sine', 0.18, 0);
    playTone(784, 880, 0.18, 'sine', 0.18, 0.1);
  }

  function playKick(): void {
    playTone(150, 52, 0.11, 'sine', 0.26, 0);
    playTone(320, 120, 0.06, 'triangle', 0.14, 0);
  }

  function playGoalCheer(): void {
    // Festive chord + stadium noise swell
    playTone(523.25, 523.25, 0.25, 'triangle', 0.2, 0);
    playTone(659.25, 659.25, 0.25, 'triangle', 0.2, 0.1);
    playTone(783.99, 783.99, 0.45, 'triangle', 0.22, 0.2);
    playTone(1046.5, 1046.5, 0.5, 'sine', 0.2, 0.3);
    const audioCtx = ensureContext();
    if (audioCtx !== null && masterGain !== null && noiseBuffer !== null && !muted) {
      for (let i = 0; i < 4; i += 1) {
        const src = audioCtx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 950 + i * 260;
        filter.Q.value = 0.7;
        const gain = audioCtx.createGain();
        const t = audioCtx.currentTime + i * 0.16;
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        src.start(t);
        src.stop(t + 0.32);
      }
    }
  }

  function playRaceBeep(): void {
    playTone(440, 440, 0.14, 'square', 0.14, 0);
  }

  function playRaceGo(): void {
    playTone(880, 1046, 0.32, 'sawtooth', 0.16, 0);
  }

  function playMissionComplete(): void {
    playTone(523.25, 523.25, 0.16, 'triangle', 0.22, 0);
    playTone(659.25, 659.25, 0.16, 'triangle', 0.22, 0.11);
    playTone(783.99, 783.99, 0.34, 'triangle', 0.25, 0.22);
  }

  function playMissionFail(): void {
    playTone(349.23, 311.13, 0.22, 'sawtooth', 0.14, 0);
    playTone(277.18, 220, 0.35, 'sawtooth', 0.14, 0.18);
  }

  function playError(): void {
    playTone(220, 180, 0.14, 'square', 0.1, 0);
  }

  return {
    unlock,
    isMuted: () => muted,
    toggleMute,
    updateFootsteps,
    updateEngine,
    updateHorn,
    playJump,
    playDoor,
    playFuelPump,
    playPurchase,
    playCollect,
    playNpcThanks,
    playKick,
    playGoalCheer,
    playRaceBeep,
    playRaceGo,
    playMissionComplete,
    playMissionFail,
    playError,
  };
}

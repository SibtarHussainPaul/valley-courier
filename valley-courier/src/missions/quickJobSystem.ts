import { ECONOMY_CONFIG } from '../economy/economySystem';
import { QUICK_JOB_DESTINATIONS, type JobStopSpec } from '../world/valleyLayout';

export interface QuickJobSystem {
  readonly isActive: () => boolean;
  readonly getActiveDestination: () => JobStopSpec | null;
  readonly getStatusLabel: () => string;
  readonly startJob: () => JobStopSpec;
  readonly completeJob: () => number;
  readonly failJob: () => void;
}

export function createQuickJobSystem(): QuickJobSystem {
  let nextDestinationIndex = 0;
  let activeDestination: JobStopSpec | null = null;

  function startJob(): JobStopSpec {
    if (activeDestination !== null) {
      throw new Error('Cannot start a quick job while one is already active');
    }
    const stop = QUICK_JOB_DESTINATIONS[nextDestinationIndex];
    if (stop === undefined) {
      throw new Error(`Invalid quick job destination index: ${nextDestinationIndex}`);
    }
    activeDestination = stop;
    nextDestinationIndex = (nextDestinationIndex + 1) % QUICK_JOB_DESTINATIONS.length;
    return stop;
  }

  function completeJob(): number {
    if (activeDestination === null) {
      throw new Error('Cannot complete a quick job when none is active');
    }
    activeDestination = null;
    return ECONOMY_CONFIG.quickJobPay;
  }

  function failJob(): void {
    activeDestination = null;
  }

  function getStatusLabel(): string {
    if (activeDestination === null) {
      return `On-foot job ready at Food Shop ($${ECONOMY_CONFIG.quickJobPay})`;
    }
    return `Deliver parcel on foot → ${activeDestination.name} ($${ECONOMY_CONFIG.quickJobPay})`;
  }

  return {
    isActive: () => activeDestination !== null,
    getActiveDestination: () => activeDestination,
    getStatusLabel,
    startJob,
    completeJob,
    failJob,
  };
}

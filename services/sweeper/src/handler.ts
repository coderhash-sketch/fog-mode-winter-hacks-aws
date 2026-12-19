import { FogModeRuntime, logJson } from '@fog-mode/shared';

/**
 * Staleness Sweeper Lambda triggered by EventBridge Scheduler (Blueprint Section 7.2 & 9.4).
 * Ensures confidence decays even when no train update events arrive.
 */
export function createSweeperHandler(runtime: FogModeRuntime) {
  return async () => {
    const sweptCount = runtime.runStalenessSweep();
    logJson('INFO', 'sweeper', 'Completed staleness sweep', { sweptCount, feedHealthy: runtime.feedHealthy });
    return { statusCode: 200, sweptCount };
  };
}

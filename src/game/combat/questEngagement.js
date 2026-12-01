const DEFAULT_MEMORY = 4500;
const AWARENESS_MS = 150;

export function questEngagementMemory(config) {
  const value = config.questEncounters?.engagementMemoryMs;
  return Number.isInteger(value) && value >= 2500 && value <= 12000 ? value : DEFAULT_MEMORY;
}

// Perception runs every gameplay tick, independent of locomotion or attack
// locks. A windup, recovery, jump or short break in sight cannot rearm the alert.
export function observeQuestTarget(state, now, sensed, memoryMs) {
  if (!sensed) {
    if (now >= state.expiresAt) state.active = false;
    return false;
  }
  const acquired = !state.active;
  state.active = true;
  state.expiresAt = now + memoryMs;
  if (acquired) state.alertUntil = now + AWARENESS_MS;
  return acquired;
}

const DEFAULT_MEMORY = 4500;

export function questEngagementMemory(config) {
  const value = config.questEncounters?.engagementMemoryMs;
  return Number.isInteger(value) && value >= 2500 && value <= 12000 ? value : DEFAULT_MEMORY;
}

// Perception runs independently of attacks and movement, including jumps.
export function observeQuestTarget(state, now, sensed, memoryMs) {
  if (sensed) state.expiresAt = now + memoryMs;
  state.active = now < state.expiresAt;
  return state.active;
}

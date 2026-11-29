/**
 * Phase 3 §2 — device tier detection.
 *
 * Tiers: potato | lite (default) | standard. Persisted per device; the user
 * may override in Settings. A device without WebGPU gets TutorMode 'static'
 * (never a dead pane).
 */
export type DeviceTier = "potato" | "lite" | "standard";
export type TutorMode = "llm" | "static";

const TIER_KEY = "mow.tutor.deviceTier";
const MODE_KEY = "mow.tutor.mode";

export interface DeviceProfile {
  tier: DeviceTier | null;
  gpu: boolean;
  deviceMemory: number | undefined;
  cores: number;
}

export function detectDeviceProfile(): DeviceProfile {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    gpu?: unknown;
  };
  const gpu = Boolean(nav.gpu);
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory;
  let tier: DeviceTier | null = null;
  if (gpu) {
    if ((memory ?? 0) >= 8 && cores >= 8) tier = "standard";
    else if ((memory ?? 0) >= 4 || cores >= 4) tier = "lite";
    else tier = "potato";
  }
  return { tier, gpu, deviceMemory: memory, cores };
}

export function readPersistedTier(): DeviceTier | null {
  try {
    const raw = window.localStorage.getItem(TIER_KEY);
    if (raw === "potato" || raw === "lite" || raw === "standard") return raw;
  } catch {
    // ignore
  }
  return null;
}

export function persistTier(tier: DeviceTier): void {
  try {
    window.localStorage.setItem(TIER_KEY, tier);
  } catch {
    // ignore
  }
}

export function readPersistedMode(): TutorMode | null {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    if (raw === "llm" || raw === "static") return raw;
  } catch {
    // ignore
  }
  return null;
}

export function persistMode(mode: TutorMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // ignore
  }
}

/** Request persistent storage (called when the user wakes Mochi). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

/** Resolve the effective device tier, honoring persisted choice/user override. */
export function resolveDeviceTier(): { tier: DeviceTier | null; mode: TutorMode } {
  const persistedMode = readPersistedMode();
  if (persistedMode === "static") return { tier: null, mode: "static" };
  const profile = detectDeviceProfile();
  const persistedTier = readPersistedTier();
  if (persistedMode === "llm" && profile.tier) {
    return { tier: persistedTier ?? profile.tier, mode: "llm" };
  }
  if (!profile.tier) return { tier: null, mode: "static" };
  return { tier: persistedTier ?? profile.tier, mode: "llm" };
}

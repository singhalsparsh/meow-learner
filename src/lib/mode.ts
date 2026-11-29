export type AppMode = "guided" | "text" | "simple";

export function getMode(): AppMode {
  if (typeof window === "undefined") return "guided";
  try {
    const stored = window.localStorage.getItem("mow.mode");
    if (stored === "guided" || stored === "text" || stored === "simple") return stored;
  } catch {
    // ignore
  }
  return "guided";
}

import { create } from "zustand";

interface SessionState {
  currentQuestionId: string | null;
  localOnly: boolean;
  xp: number;
  setCurrentQuestionId: (questionId: string | null) => void;
  setLocalOnly: (localOnly: boolean) => void;
  addXp: (gain: number) => void;
}

/**
 * Tiny client-side session slice. `xp` is a placeholder until Phase 6 derives
 * it from synced progress; UI shows 0 for now.
 */
export const useSessionStore = create<SessionState>((set) => ({
  currentQuestionId: null,
  localOnly: false,
  xp: 0,
  setCurrentQuestionId: (currentQuestionId) => set({ currentQuestionId }),
  setLocalOnly: (localOnly) => set({ localOnly }),
  addXp: (gain) => set((state) => ({ xp: state.xp + gain })),
}));

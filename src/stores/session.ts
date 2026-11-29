import { create } from "zustand";

interface SessionState {
  currentQuestionId: string | null;
  localOnly: boolean;
  xp: number;
  tutorOpen: boolean;
  tutorRequestId: number;
  setCurrentQuestionId: (questionId: string | null) => void;
  setLocalOnly: (localOnly: boolean) => void;
  addXp: (gain: number) => void;
  setTutorOpen: (open: boolean) => void;
  requestTutor: () => void;
}

/**
 * Tiny client-side session slice. `xp` is a placeholder until Phase 6 derives
 * it from synced progress; UI shows 0 for now. `tutorOpen` drives the tablet
 * slide-over tutor pane; `tutorRequestId` increments whenever the AI tab asks
 * the workspace to bring the tutor pane into view.
 */
export const useSessionStore = create<SessionState>((set) => ({
  currentQuestionId: null,
  localOnly: false,
  xp: 0,
  tutorOpen: false,
  tutorRequestId: 0,
  setCurrentQuestionId: (currentQuestionId) => set({ currentQuestionId }),
  setLocalOnly: (localOnly) => set({ localOnly }),
  addXp: (gain) => set((state) => ({ xp: state.xp + gain })),
  setTutorOpen: (tutorOpen) => set({ tutorOpen }),
  requestTutor: () => set((state) => ({ tutorRequestId: state.tutorRequestId + 1 })),
}));

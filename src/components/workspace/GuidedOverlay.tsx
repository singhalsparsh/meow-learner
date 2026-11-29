"use client";

import { useEffect, useRef, useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import type { Question } from "@/lib/content/schema";
import { buildColdOpen, type ColdOpenBeat } from "@/lib/tutor/cold-open";
import { markDelivered } from "@/lib/tutor/session-resume";

type Stage = "preflight" | "setup" | "mic" | "cold" | "finishing";
type VoiceChoice = "local" | "google" | "text";

function getVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === "undefined") return [];
  return speechSynthesis.getVoices();
}

function pickVoice(choice: VoiceChoice): SpeechSynthesisVoice | null {
  const voices = getVoices();
  if (choice === "google") {
    return voices.find((v) => !v.localService && v.name.includes("Google")) ?? voices[0] ?? null;
  }
  return voices.find((v) => v.localService) ?? voices[0] ?? null;
}

function speak(text: string, choice: VoiceChoice, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (choice === "text" || typeof speechSynthesis === "undefined") {
      window.setTimeout(resolve, Math.min(5000, text.length * 40));
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pickVoice(choice);
      if (voice) utterance.voice = voice;
      utterance.rate = rate;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      speechSynthesis.speak(utterance);
      window.setTimeout(resolve, Math.max(8000, text.length * 120));
    } catch {
      window.setTimeout(resolve, 4000);
    }
  });
}

function cancelSpeech(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export function GuidedOverlayHost({ question }: { question: Question }) {
  const [done, setDone] = useState(false);
  if (question.voiceReady && !done) {
    return <GuidedOverlay question={question} onDone={() => setDone(true)} />;
  }
  return null;
}

export function GuidedOverlay({ question, onDone }: { question: Question; onDone: () => void }) {
  const [beats] = useState<ColdOpenBeat[]>(() => buildColdOpen(question));
  const [stage, setStage] = useState<Stage>("preflight");
  const [voice, setVoice] = useState<VoiceChoice>("local");
  const [beatIndex, setBeatIndex] = useState(0);
  const abort = useRef(false);

  useEffect(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
    const timer = window.setTimeout(() => setStage("setup"), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => cancelSpeech();
  }, []);

  const beginColdOpen = async () => {
    setStage("cold");
    abort.current = false;
    for (let i = 0; i < beats.length; i++) {
      if (abort.current) return;
      setBeatIndex(i);
      await speak(beats[i]!.text, voice);
    }
    markDelivered(question.slug);
    setStage("finishing");
    window.setTimeout(onDone, 300);
  };

  const skip = () => {
    abort.current = true;
    cancelSpeech();
    markDelivered(question.slug);
    setStage("finishing");
    window.setTimeout(onDone, 200);
  };

  const repeat = async () => {
    cancelSpeech();
    if (beatIndex < beats.length) {
      await speak(beats[beatIndex]!.text, voice, 0.75);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-6 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 text-center shadow-2xl">
        <Mochi variant="curl" size={48} className="mx-auto text-accent" />

        {stage === "preflight" && (
          <>
            <p className="mt-3 text-base font-medium text-foreground">Preparing your lesson…</p>
            <div className="mx-auto mt-4 h-1.5 w-2/3 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-accent/60" />
            </div>
          </>
        )}

        {stage === "setup" && (
          <>
            <p className="mt-3 text-sm text-foreground">How should Mochi teach you?</p>
            <div className="mt-4 space-y-2 text-left">
              <button
                onClick={() => {
                  setVoice("local");
                  setStage("mic");
                }}
                className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left transition-colors hover:bg-surface"
              >
                <div className="text-sm font-medium text-foreground">Local voice</div>
                <div className="text-[11px] text-muted-foreground">~0 MB · free, offline, instant</div>
              </button>
              <button
                onClick={() => {
                  setVoice("google");
                  setStage("mic");
                }}
                className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left transition-colors hover:bg-surface"
              >
                <div className="text-sm font-medium text-foreground">Google voices</div>
                <div className="text-[11px] text-muted-foreground">~0 MB · needs internet</div>
              </button>
              <button
                onClick={() => {
                  setVoice("text");
                  setStage("mic");
                }}
                className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left transition-colors hover:bg-surface"
              >
                <div className="text-sm font-medium text-foreground">Use text only</div>
                <div className="text-[11px] text-muted-foreground">no voice, still a teacher</div>
              </button>
            </div>
          </>
        )}

        {stage === "mic" && (
          <>
            <p className="mt-3 text-sm text-foreground">Mochi needs your mic to teach out loud.</p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                onClick={() => void beginColdOpen()}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Enable mic
              </button>
              <button onClick={() => void beginColdOpen()} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                Skip mic
              </button>
            </div>
          </>
        )}

        {stage === "cold" && (
          <>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Beat {beatIndex + 1} of {beats.length}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-foreground/90">
              {beats[beatIndex]?.text}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button onClick={() => void skip()} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                Skip
              </button>
              <button onClick={() => void repeat()} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                Repeat
              </button>
            </div>
          </>
        )}

        {stage === "finishing" && (
          <p className="mt-3 text-sm text-foreground">Let’s start coding — Mochi is listening.</p>
        )}
      </div>
    </div>
  );
}

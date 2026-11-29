"use client";

import { useRef, useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Question } from "@/lib/content/schema";
import { buildColdOpen, type ColdOpenBeat } from "@/lib/tutor/cold-open";
import { matchVoiceCommand, type VoiceCommand } from "@/lib/tutor/voice-commands";
import { hasDelivered, markDelivered, replayIntro } from "@/lib/tutor/session-resume";
import { hintCard, nextHintLevel, MAX_HINT_LEVEL } from "@/lib/tutor/hints";
import { useJudgeStore } from "@/stores/judge";
import { ANON_USER_ID } from "@/lib/local/progress.repo";

type Stage = "preflight" | "setup" | "warming" | "mic" | "cold" | "practice" | "done";
type VoiceChoice = "local" | "google" | "private-ear" | "text";

const VOICE_STORAGE = "mow.voice.choice";

function readVoiceChoice(): VoiceChoice | null {
  try {
    const raw = window.localStorage.getItem(VOICE_STORAGE);
    if (raw === "local" || raw === "google" || raw === "text") return raw;
  } catch {
    // ignore
  }
  return null;
}

function writeVoiceChoice(choice: VoiceChoice): void {
  try {
    window.localStorage.setItem(VOICE_STORAGE, choice);
  } catch {
    // ignore
  }
}

function getVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === "undefined") return [];
  return speechSynthesis.getVoices();
}

function isEnglish(voice: SpeechSynthesisVoice): boolean {
  return voice.lang.toLowerCase().startsWith("en");
}

function pickVoice(choice: VoiceChoice): SpeechSynthesisVoice | null {
  const voices = getVoices();
  if (choice === "google") {
    return (
      voices.find((v) => !v.localService && v.name.includes("Google") && isEnglish(v)) ??
      voices.find((v) => !v.localService && v.name.includes("Google")) ??
      voices.find((v) => isEnglish(v)) ??
      voices[0] ??
      null
    );
  }
  return (
    voices.find((v) => v.localService && isEnglish(v)) ??
    voices.find((v) => v.localService) ??
    voices.find((v) => isEnglish(v)) ??
    voices[0] ??
    null
  );
}

function speak(text: string, choice: VoiceChoice, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (choice === "text" || typeof speechSynthesis === "undefined") {
      window.setTimeout(resolve, Math.min(6000, text.length * 45));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(choice);
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    speechSynthesis.speak(utterance);
    // safety net
    window.setTimeout(resolve, Math.max(8000, text.length * 120));
  });
}

function cancelSpeech(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export function GuidedTutor({ question }: { question: Question }) {
  const [beats] = useState<ColdOpenBeat[]>(() => buildColdOpen(question));
  const [stage, setStage] = useState<Stage>("preflight");
  const [voice, setVoice] = useState<VoiceChoice | null>(() => readVoiceChoice());
  const [beatsDone, setBeatsDone] = useState(0);
  const [taught] = useState(() => hasDelivered(question.slug));
  const [level, setLevel] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [log, setLog] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [asrAvailable] = useState(
    () => typeof window !== "undefined" && Boolean((window as { SpeechRecognition?: unknown }).SpeechRecognition),
  );
  const [micError, setMicError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const propose = useJudgeStore((s) => s.propose);
  const launch = useJudgeStore((s) => s.launch);
  const snapshot = useJudgeStore((s) => s.snapshot);
  const outcomes = useJudgeStore((s) => s.outcomes);
  const lastVerdict = outcomes.length ? outcomes[outcomes.length - 1]!.result.verdict : null;

  const push = (role: "user" | "assistant", content: string) =>
    setLog((l) => [...l, { role, content }]);

  const startColdOpen = async () => {
    setStage("cold");
    setBeatsDone(0);
    for (let i = 0; i < beats.length; i++) {
      if (busyRef.current) return;
      setBeatsDone(i + 1);
      await speak(beats[i]!.text, voice ?? "local");
    }
    markDelivered(question.slug);
    setStage("practice");
  };

  const skipIntro = () => {
    cancelSpeech();
    busyRef.current = true;
    markDelivered(question.slug);
    setStage("practice");
  };

  const repeatBeat = () => {
    cancelSpeech();
    if (beatsDone > 0) {
      const idx = Math.min(beatsDone, beats.length) - 1;
      void speak(beats[idx]!.text, voice ?? "local", 0.75).then(() =>
        setStage("practice"),
      );
    }
  };

  const revealSolution = () => {
    const targetLang = snapshot.lang === "c" ? "c" : "cpp";
    const useLeet = snapshot.mode === "leetcode";
    const src = useLeet
      ? (question.solutionLeet?.[targetLang] ?? question.solution.code[targetLang] ?? "")
      : (question.solution.code[targetLang] ?? "");
    setRevealed(true);
    propose({ lang: targetLang, source: src });
  };

  const runCommand = async (command: VoiceCommand) => {
    switch (command) {
      case "stuck":
      case "approach": {
        const next = nextHintLevel(level);
        setLevel(next);
        push("assistant", hintCard(question, next) ?? "Try the next step on your own.");
        break;
      }
      case "hint": {
        const next = nextHintLevel(level);
        setLevel(next);
        push("assistant", hintCard(question, next) ?? "That's all the hints.");
        break;
      }
      case "repeat":
        repeatBeat();
        break;
      case "example": {
        const example = question.statement.examples[1] ?? question.statement.examples[0];
        if (example) push("assistant", `Example: input ${example.input} → output ${example.output}`);
        break;
      }
      case "run":
        await launch("run", question, ANON_USER_ID);
        break;
      case "submit":
        await launch("submit", question, ANON_USER_ID);
        break;
      case "why": {
        push(
          "assistant",
          lastVerdict
            ? `Your last result was ${lastVerdict}. Compare what you printed with the expected output — the failing case is one of the visible ones if it's not hidden.`
            : "Run or submit first, then ask why it failed.",
        );
        break;
      }
      case "code":
        if (!revealed) {
          if (confirming) {
            revealSolution();
            setConfirming(false);
          } else {
            setConfirming(true);
            push("assistant", "I can reveal the reference — say or tap confirm to proceed.");
          }
        } else {
          push("assistant", "The solution is already in your editor.");
        }
        break;
      case "stop":
        cancelSpeech();
        break;
      case "done":
        cancelSpeech();
        setStage("done");
        push("assistant", "Great session — you can come back to this one anytime.");
        break;
      case "quiz":
        push(
          "assistant",
          "Before you code: what's the very first thing you check for this problem?",
        );
        break;
      default:
        break;
    }
  };

  const handleTranscript = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const match = matchVoiceCommand(trimmed);
    if (match.command) {
      push("user", trimmed);
      await runCommand(match.command);
    } else {
      push("user", trimmed);
      push("assistant", "I heard you — try a voice command like 'hint', 'run it', or type your question.");
    }
  };

  const grantMic = async () => {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMicError("Mic denied — continuing in text mode.");
    }
    setStage("practice");
  };

  return (
    <TooltipProvider>
      <div data-guided-tutor className="flex h-full min-h-0 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
          <Mochi variant="curl" size={28} className="shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Mochi</p>
            <p className="truncate text-[11px] text-muted-foreground">{stage}</p>
          </div>
        </header>

        <div className="meow-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {stage === "preflight" && (
            <div className="rounded-xl border border-border bg-surface p-4 text-center">
              <Mochi variant="peek" size={32} className="mx-auto text-accent" />
              <p className="mt-2 text-sm text-foreground">Preparing your lesson…</p>
              {taught ? (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">Mochi taught you this one — resume?</p>
                  <div className="mt-3 flex justify-center gap-2">
                    <button onClick={() => setStage("practice")} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground">
                      Resume
                    </button>
                    <button
                      onClick={() => {
                        replayIntro(question.slug);
                        setStage("setup");
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground"
                    >
                      Replay the intro
                    </button>
                  </div>
                </>
              ) : (
                <button
                  onClick={() => {
                    setStage("setup");
                    void window.setTimeout(() => {
                      if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
                    }, 0);
                  }}
                  className="mt-3 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground"
                >
                  Start
                </button>
              )}
            </div>
          )}

          {stage === "setup" && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">How should Mochi talk?</p>
              {[
                { id: "local" as const, name: "Local voice", cost: "~0 MB", note: "Free, offline, instant." },
                { id: "google" as const, name: "Google voices", cost: "~0 MB", note: "Needs internet." },
                { id: "private-ear" as const, name: "Private ear (Whisper)", cost: "~74 MB once", note: "On-device speech recognition." },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setVoice(opt.id);
                    writeVoiceChoice(opt.id);
                    setStage("mic");
                  }}
                  className="w-full rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:bg-surface-2"
                >
                  <div className="text-sm font-medium text-foreground">{opt.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {opt.cost} · {opt.note}
                  </div>
                </button>
              ))}
              <button
                onClick={() => {
                  setVoice("text");
                  writeVoiceChoice("text");
                  setStage("practice");
                }}
                className="w-full rounded-xl border border-border bg-surface p-3 text-left text-sm text-foreground transition-colors hover:bg-surface-2"
              >
                Use text only
              </button>
            </div>
          )}

          {stage === "warming" && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-sm text-foreground">Warming up…</p>
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                <div>model — ready</div>
                <div>voice — ready</div>
                <div>ear — ready</div>
              </div>
              <button onClick={() => setStage("mic")} className="mt-3 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground">
                Continue
              </button>
            </div>
          )}

          {stage === "mic" && (
            <div className="rounded-xl border border-border bg-surface p-4 text-center">
              <p className="text-sm text-foreground">Mochi needs your mic to teach out loud.</p>
              {micError && <p className="mt-1 text-xs text-accent">{micError}</p>}
              <div className="mt-3 flex justify-center gap-2">
                <button onClick={() => void grantMic()} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground">
                  Enable mic
                </button>
                <button onClick={() => setStage("practice")} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                  Type instead
                </button>
              </div>
              {!asrAvailable && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Speech recognition isn’t available in this browser — voice replies work, but you’ll type commands.
                </p>
              )}
            </div>
          )}

          {stage === "cold" && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-sm text-foreground">
                Beat {Math.min(beatsDone, beats.length)} of {beats.length}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-foreground/90">
                {beats[Math.min(beatsDone, beats.length) - 1]?.text ?? ""}
              </p>
              <div className="mt-3 flex gap-2">
                <button onClick={skipIntro} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                  Skip
                </button>
                <button onClick={repeatBeat} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                  Repeat
                </button>
              </div>
            </div>
          )}

          {(stage === "practice" || stage === "done") && (
            <div className="space-y-2">
              {log.map((entry, i) => (
                <div
                  key={i}
                  className={
                    "rounded-xl px-3 py-2 text-[13px] leading-relaxed " +
                    (entry.role === "user"
                      ? "ml-8 bg-surface-2 text-foreground"
                      : "mr-8 border border-border bg-surface text-foreground/90")
                  }
                >
                  {entry.content}
                </div>
              ))}
              {stage === "done" && (
                <button
                  onClick={() => {
                    setStage("preflight");
                    setLog([]);
                    setLevel(0);
                  }}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground"
                >
                  Back to the question
                </button>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-3 py-3">
          {stage === "practice" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const input = event.currentTarget.elements.namedItem("cmd") as HTMLInputElement;
                void handleTranscript(input.value);
                input.value = "";
              }}
              className="flex items-center gap-2"
            >
              <input
                name="cmd"
                placeholder='Say or type: "hint", "run it", "done"…'
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              />
              <button type="submit" className="rounded-lg bg-accent px-3 py-2 text-xs font-medium text-primary-foreground">
                Send
              </button>
            </form>
          )}
          {stage === "practice" && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <button type="button" onClick={() => void runCommand("hint")} className="rounded border border-border px-2 py-1">
                Hint
              </button>
              <button type="button" onClick={() => void runCommand("run")} className="rounded border border-border px-2 py-1">
                Run it
              </button>
              <button type="button" onClick={() => void runCommand("submit")} className="rounded border border-border px-2 py-1">
                Submit
              </button>
              <button type="button" onClick={() => void runCommand("why")} className="rounded border border-border px-2 py-1">
                Why failed
              </button>
              <button type="button" onClick={() => void runCommand("done")} className="rounded border border-border px-2 py-1">
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}

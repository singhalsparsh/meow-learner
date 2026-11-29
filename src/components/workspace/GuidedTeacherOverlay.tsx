"use client";

import { useEffect, useRef, useState } from "react";
import { Mochi } from "@/components/mascot/Mochi";
import type { Question } from "@/lib/content/schema";
import { buildColdOpen, type ColdOpenBeat } from "@/lib/tutor/cold-open";
import { matchVoiceCommand, type VoiceCommand } from "@/lib/tutor/voice-commands";
import { markDelivered } from "@/lib/tutor/session-resume";
import { getMode, type AppMode } from "@/lib/mode";
import { hintCard, nextHintLevel } from "@/lib/tutor/hints";
import { isFiller, safeSpoken } from "@/lib/tutor/speech";
import { assembleContext } from "@/lib/tutor/context";
import { SYSTEM_PROMPT, OUTPUT_LIMITS } from "@/lib/tutor/prompts";
import { ensureEngine, EngineUnavailable, type LLMChatMessage } from "@/lib/llm/engine";

type Stage = "preflight" | "setup" | "voicetest" | "lang" | "mic" | "teaching" | "approach" | "live";
type VoiceChoice = "local" | "google" | "indian" | "text";

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function getRecognition(): SpeechRecognitionLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike };
  if (!w.SpeechRecognition) return null;
  const rec = new w.SpeechRecognition();
  rec.continuous = true;
  rec.interimResults = false;
  rec.lang = "en-US";
  return rec;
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
      voices.find((v) => isEnglish(v)) ??
      null
    );
  }
  if (choice === "indian") {
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ??
      voices.find((v) => isEnglish(v)) ??
      null
    );
  }
  return (
    voices.find((v) => v.localService && isEnglish(v)) ??
    voices.find((v) => isEnglish(v)) ??
    null
  );
}

function speak(text: string, choice: VoiceChoice, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (choice === "text" || typeof speechSynthesis === "undefined") {
      window.setTimeout(resolve, Math.min(5000, text.length * 40));
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(safeSpoken(text));
      const voice = pickVoice(choice);
      if (voice) utterance.voice = voice;
      utterance.rate = rate;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      speechSynthesis.speak(utterance);
      window.setTimeout(resolve, Math.max(10_000, text.length * 130));
    } catch {
      window.setTimeout(resolve, 5000);
    }
  });
}

function cancelSpeech(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

interface LessonSegment {
  title: string;
  text: string;
}

function buildLesson(question: Question): LessonSegment[] {
  const beats = buildColdOpen(question);
  const format = (key: string) => question.statement[key as "inputFormat" | "outputFormat"] ?? "";
  const segments: LessonSegment[] = [];
  const byId = (id: ColdOpenBeat["id"]) => beats.find((b) => b.id === id)?.text ?? "";

  segments.push({ title: "Welcome", text: byId("greet") });
  segments.push({ title: "The problem", text: byId("frame") });
  segments.push({ title: "Key words", text: byId("terms") });
  segments.push({ title: "What you get and what to return", text: `${format("inputFormat")} ${format("outputFormat")}`.trim() });
  segments.push({ title: "The rules", text: `Keep these constraints in mind: ${(question.constraints ?? []).join(" ")}` });
  segments.push({ title: "Example", text: byId("example") });
  for (let i = 1; i < question.statement.examples.length; i++) {
    const ex = question.statement.examples[i]!;
    segments.push({ title: `Example ${i + 1}`, text: `Input: ${ex.input}. Output: ${ex.output}.` });
  }
  segments.push({ title: "How it's tested", text: byId("tests") });
  segments.push({ title: "Where to start", text: byId("handover") });
  return segments;
}

export function GuidedTeacherOverlayHost({ question }: { question: Question }) {
  const [open, setOpen] = useState(true);
  const [mode, setMode] = useState<AppMode>(() => getMode());

  useEffect(() => {
    const sync = () => setMode(getMode());
    window.addEventListener("mow-mode-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("mow-mode-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (mode !== "guided" || !question.voiceReady || !open) return null;

  return (
    <GuidedTeacherOverlay question={question} onDone={() => setOpen(false)} />
  );
}

export function GuidedTeacherOverlay({ question, onDone }: { question: Question; onDone: () => void }) {
  const [segments] = useState<LessonSegment[]>(() => buildLesson(question));
  const [stage, setStage] = useState<Stage>("preflight");
  const [voice, setVoice] = useState<VoiceChoice>("local");
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [approachText, setApproachText] = useState("");
  const [approachStatus, setApproachStatus] = useState<"idle" | "good" | "rethink">("idle");
  const [liveLog, setLiveLog] = useState<Array<{ who: "user" | "mochi"; text: string }>>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [processing, setProcessing] = useState(false);
  const abortRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const busyRef = useRef(false);
  const keepLiveRef = useRef(true);
  const lastSpeechAtRef = useRef(0);
  const hintRef = useRef(0);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  const startTeaching = async () => {
    setStage("teaching");
    abortRef.current = false;
    for (let i = 0; i < segments.length; i++) {
      if (abortRef.current) return;
      setSegmentIndex(i);
      setSpeaking(true);
      try {
        await speak(segments[i]!.text, voice);
      } finally {
        setSpeaking(false);
      }
    }
    setStage("approach");
    await assistantSpeak("Take a moment and think. Tell me your first step — in your own words.");
  };

  const verifyApproach = async (text: string) => {
    const bullets = (question.solution.approachBullets ?? []).join(" ").toLowerCase();
    const tokens = text.toLowerCase().split(/\W+/).filter((t) => t.length > 3);
    const hits = tokens.filter((t) => bullets.includes(t)).length;
    if (text.trim().length < 12 || hits === 0) {
      setApproachStatus("rethink");
      await assistantSpeak(
        "That's a start, but let's think sharper. What would you check first — pairs, order, or the running total?",
      );
      return;
    }
    setApproachStatus("good");
    await assistantSpeak("Good — that matches a real approach. Let's code.");
    window.setTimeout(() => {
      markDelivered(question.slug);
      setApproachText("");
      setApproachStatus("idle");
      beginLive();
    }, 900);
  };

  const skipTeaching = () => {
    abortRef.current = true;
    cancelSpeech();
    markDelivered(question.slug);
    onDone();
  };

  const repeatSegment = async () => {
    cancelSpeech();
    if (segmentIndex < segments.length) {
      await speak(segments[segmentIndex]!.text, voice, 0.75);
    }
  };

  const assistantSpeak = async (text: string) => {
    setLiveLog((l) => [...l, { who: "mochi", text }]);
    setSpeaking(true);
    try {
      await speak(text, voice);
    } finally {
      setSpeaking(false);
    }
  };

  const runCommand = async (command: VoiceCommand, levelNow: number): Promise<number> => {
    switch (command) {
      case "stuck":
      case "approach":
      case "hint": {
        const next = nextHintLevel(levelNow);
        const hint = hintCard(question, next);
        await assistantSpeak(hint ?? "Try the next step on your own.");
        return next;
      }
      case "repeat":
        await repeatSegment();
        return levelNow;
      case "example": {
        const ex = question.statement.examples[1] ?? question.statement.examples[0];
        if (ex) await assistantSpeak(`Example: input ${ex.input}, output ${ex.output}.`);
        return levelNow;
      }
      case "why":
        await assistantSpeak(
          "Look at what your program printed compared to the expected output. The failing visible case will tell you which input broke.",
        );
        return levelNow;
      case "code":
        await assistantSpeak("I can reveal the reference solution after your confirmation — say 'yes' to confirm.");
        return levelNow;
      case "stop":
        cancelSpeech();
        return levelNow;
      case "done":
        await assistantSpeak("Great work. Let's close the lesson.");
        cancelSpeech();
        onDone();
        return levelNow;
      default:
        return levelNow;
    }
  };

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (next) {
      recognitionRef.current?.stop();
      setListening(false);
      cancelSpeech();
    } else {
      recognitionRef.current?.start();
      setListening(true);
    }
  };

  const chatResponse = async (text: string) => {
    try {
      const engine = await ensureEngine();
      const context = assembleContext({
        question,
        hintLevel: 0,
        lastTurns: [],
        codeExcerpt: "",
        verdict: null,
      });
      const prompt = `${SYSTEM_PROMPT}\n\n${context}\n\nStudent: ${text}\nMochi:`;
      const reply = await engine.generate(
        [{ role: "user", content: prompt }] as LLMChatMessage[],
        { ...OUTPUT_LIMITS, stop: [...OUTPUT_LIMITS.stop] },
      );
      await assistantSpeak(reply.trim().replace(/<think>[\s\S]*?<\/think>/g, ""));
    } catch (error) {
      await assistantSpeak(
        error instanceof EngineUnavailable
          ? "The model isn't loaded, but I'm still here — try a command like 'hint'."
          : "I had trouble with that. Try a command like 'hint' or 'run it'.",
      );
    }
  };

  const beginLive = () => {
    setStage("live");
    const recognition = getRecognition();
    if (!recognition) {
      setListening(false);
      void assistantSpeak("I'm here and ready. You can speak or type commands — say 'done' when you finish.");
      return;
    }

    recognitionRef.current = recognition;
    lastSpeechAtRef.current = Date.now();
    hintRef.current = 0;

    recognition.onresult = (event) => {
      lastSpeechAtRef.current = Date.now();
      const last = event.results[event.results.length - 1];
      const transcript = last?.[0]?.transcript?.trim() ?? "";
      if (!transcript || isFiller(transcript)) return;
      setLiveLog((l) => [...l, { who: "user", text: transcript }]);
      void (async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        try {
          const match = matchVoiceCommand(transcript);
          if (match.command) {
            hintRef.current = await runCommand(match.command, hintRef.current);
          } else {
            await chatResponse(transcript);
          }
        } finally {
          busyRef.current = false;
        }
      })();
    };

    const restart = () => {
      if (!keepLiveRef.current || mutedRef.current) return;
      window.setTimeout(() => {
        try {
          recognition.start();
          setListening(true);
        } catch {
          setListening(false);
        }
      }, 450);
    };

    recognition.onerror = () => {
      setListening(false);
      restart();
    };

    recognition.onend = () => {
      setListening(false);
      restart();
    };

    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }

    // Idle check-in: if the student pauses, ask once whether they need help.
    const idle = window.setInterval(() => {
      if (busyRef.current) return;
      if (Date.now() - lastSpeechAtRef.current > 60_000) {
        lastSpeechAtRef.current = Date.now();
        void assistantSpeak("Are you stuck? Say 'hint' if you'd like a nudge.");
      }
    }, 30_000);
    return () => window.clearInterval(idle);
  };

  useEffect(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
    const timer = window.setTimeout(() => setStage("setup"), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      keepLiveRef.current = false;
      cancelSpeech();
      recognitionRef.current?.abort();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4 backdrop-blur-sm">
      <div className="flex h-[90vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        {/* Left: live problem reference */}
        <div className="meow-scroll w-1/3 overflow-y-auto border-r border-border p-5">
          <p className="text-sm font-semibold text-foreground">{question.title}</p>
          <div className="mt-2 text-[13px] leading-relaxed text-foreground/85">
            {question.statement.markdown.split("\n")[0]}
          </div>
          <div className="mt-4 space-y-3">
            {question.statement.examples.map((ex, i) => (
              <div key={i} className="rounded-xl bg-surface-2 p-3">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Example {i + 1}</div>
                <div className="mt-1 font-mono text-xs text-foreground/90">input: {ex.input}</div>
                <div className="font-mono text-xs text-foreground/90">output: {ex.output}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: teacher stage */}
        <div className="flex flex-1 flex-col">
          <div className="flex h-14 items-center gap-3 border-b border-border px-4">
            <Mochi variant="curl" size={28} className="text-accent" />
            <span className="text-sm font-medium text-foreground">Mochi</span>
            <span className="ml-auto text-[11px] text-muted-foreground">{stage}</span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto p-6 text-center">
            {stage === "preflight" && (
              <>
                <Mochi variant="peek" size={44} className="mx-auto text-accent" />
                <p className="mt-3 text-base font-medium text-foreground">Preparing your lesson…</p>
                <div className="mx-auto mt-4 h-1.5 w-2/3 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full w-2/3 animate-pulse rounded-full bg-accent/60" />
                </div>
              </>
            )}

            {stage === "setup" && (
              <>
                <p className="text-sm text-foreground">How should Mochi teach you?</p>
                <div className="mx-auto mt-4 w-72 space-y-2 text-left">
                  <button onClick={() => { setVoice("local"); setStage("voicetest"); }} className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left hover:bg-surface">
                    <div className="text-sm font-medium text-foreground">Local voice</div>
                    <div className="text-[11px] text-muted-foreground">~0 MB · free, offline</div>
                  </button>
                  <button onClick={() => { setVoice("google"); setStage("voicetest"); }} className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left hover:bg-surface">
                    <div className="text-sm font-medium text-foreground">Google voices</div>
                    <div className="text-[11px] text-muted-foreground">~0 MB · needs internet</div>
                  </button>
                  <button onClick={() => { setVoice("indian"); setStage("voicetest"); }} className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left hover:bg-surface">
                    <div className="text-sm font-medium text-foreground">English (Indian) voice</div>
                    <div className="text-[11px] text-muted-foreground">prefers en-IN voices if available</div>
                  </button>
                  <button onClick={() => { setVoice("text"); setStage("voicetest"); }} className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left hover:bg-surface">
                    <div className="text-sm font-medium text-foreground">Text only</div>
                    <div className="text-[11px] text-muted-foreground">listen + reply by typing</div>
                  </button>
                </div>
              </>
            )}

            {stage === "voicetest" && (
              <div>
                <p className="text-sm text-foreground">Testing my voice — do you hear me clearly?</p>
                <div className="mt-4 flex justify-center gap-2">
                  <button onClick={() => void speak("Can you hear me clearly?", voice)} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                    Play test
                  </button>
                  <button onClick={() => setStage("lang")} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground">
                    I can hear
                  </button>
                  <button onClick={() => { setVoice("text"); setStage("lang"); }} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                    Use text instead
                  </button>
                </div>
              </div>
            )}

            {stage === "lang" && (
              <div>
                <p className="text-sm text-foreground">Choose your language</p>
                <p className="mt-1 text-[11px] text-muted-foreground">headphones recommended · monitored</p>
                <div className="mx-auto mt-4 grid w-72 grid-cols-2 gap-2">
                  {(["c", "cpp"] as const).map((lang) => (
                    <button
                      key={lang}
                      onClick={() => {
                        try {
                          window.localStorage.setItem(`mow.learn.lang.${question.slug}`, lang);
                          window.localStorage.setItem(`mow.learn.starterMode.${question.slug}`, "raw");
                          window.localStorage.setItem(`mow.guided.locked.${question.slug}`, "1");
                        } catch { /* ignore */ }
                        setStage("mic");
                      }}
                      className="rounded-xl border border-border bg-surface-2 p-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-surface"
                    >
                      {lang === "cpp" ? "C++" : "C"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {stage === "approach" && (
              <div className="mx-auto w-full max-w-md">
                <p className="text-sm text-foreground">
                  {approachStatus === "rethink" ? "Let’s rethink — describe your first step again." : "Tell me your approach."}
                </p>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void verifyApproach(approachText);
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    value={approachText}
                    onChange={(e) => setApproachText(e.target.value)}
                    placeholder="Your first step…"
                    className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  />
                  <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground">
                    Send
                  </button>
                </form>
              </div>
            )}

            {stage === "mic" && (
              <>
                <p className="text-sm text-foreground">Mochi needs your mic to teach out loud.</p>
                <div className="mt-4 flex justify-center gap-2">
                  <button onClick={() => void startTeaching()} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground">
                    Enable mic
                  </button>
                  <button onClick={() => void startTeaching()} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground">
                    Skip mic
                  </button>
                </div>
              </>
            )}

            {stage === "teaching" && (
              <>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  {segments[segmentIndex]?.title} · {segmentIndex + 1}/{segments.length}
                </p>
                <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-foreground/90">
                  {segments[segmentIndex]?.text}
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <button onClick={() => void skipTeaching()} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                    Skip intro
                  </button>
                  <button onClick={() => void repeatSegment()} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
                    Repeat
                  </button>
                </div>
              </>
            )}

            {stage === "live" && (
              <div className="mx-auto w-full max-w-xl text-left">
                <div className="flex items-center gap-2">
                  <span className={"size-2 rounded-full " + (listening ? "animate-pulse bg-success" : "bg-muted")} />
                  <span className="text-xs text-muted-foreground">
                    {muted ? "microphone muted — type below" : listening ? "listening… speak anytime" : "microphone off — type below"}
                  </span>
                  <button
                    onClick={toggleMute}
                    className="ml-auto rounded-lg border border-border px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-surface-2"
                  >
                    {muted ? "🔇 Unmute" : "🎙 Mute"}
                  </button>
                </div>
                <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                  {liveLog.map((entry, i) => (
                    <div
                      key={i}
                      className={
                        "rounded-xl px-3 py-2 text-[13px] leading-relaxed " +
                        (entry.who === "user"
                          ? "ml-8 bg-surface-2 text-foreground"
                          : "mr-8 border border-border bg-surface text-foreground/90")
                      }
                    >
                      {entry.text}
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const input = event.currentTarget.elements.namedItem("cmd") as HTMLInputElement;
                    const text = input.value.trim();
                    input.value = "";
                    if (!text) return;
                    setLiveLog((l) => [...l, { who: "user", text }]);
                    void (async () => {
                      setProcessing(true);
                      try {
                        const match = matchVoiceCommand(text);
                        if (match.command) await runCommand(match.command, 0);
                        else await chatResponse(text);
                      } finally {
                        setProcessing(false);
                      }
                    })();
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input
                    name="cmd"
                    placeholder="Write your doubt — Mochi will explain by voice"
                    className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  />
                  <button type="submit" disabled={processing} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
                    Ask
                  </button>
                </form>

                <button
                  onClick={onDone}
                  className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-primary-foreground"
                >
                  Open the code editor →
                </button>

                {speaking && (
                  <div className="mt-4 flex h-8 items-end justify-center gap-1">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <span
                        key={i}
                        className="w-1.5 rounded-full bg-accent"
                        style={{ animation: `mochi-wave 0.7s ease-in-out ${i * 0.08}s infinite alternate` }}
                      />
                    ))}
                    <style>{`@keyframes mochi-wave { from { height: 6px; } to { height: 28px; } }`}</style>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <button onClick={() => void skipTeaching()} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground">
              End lesson
            </button>
            <span className="text-[11px] text-muted-foreground">barge-in: press Space or say “stop”</span>
          </div>
        </div>
      </div>
    </div>
  );
}

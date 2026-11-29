"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mochi } from "@/components/mascot/Mochi";
import type { Question } from "@/lib/content/schema";
import { matchVoiceCommand } from "@/lib/tutor/voice-commands";
import { hintCard, nextHintLevel } from "@/lib/tutor/hints";
import { isFiller, safeSpoken } from "@/lib/tutor/speech";
import { ensureEngine, EngineUnavailable, type LLMChatMessage } from "@/lib/llm/engine";
import { useJudgeStore } from "@/stores/judge";
import { getMode, type AppMode } from "@/lib/mode";
import { ANON_USER_ID } from "@/lib/local/progress.repo";

function speak(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === "undefined") {
      window.setTimeout(resolve, Math.min(4000, text.length * 40));
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(safeSpoken(text));
      const en = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("en"));
      if (en) utterance.voice = en;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      speechSynthesis.speak(utterance);
      window.setTimeout(resolve, Math.max(8000, text.length * 120));
    } catch {
      window.setTimeout(resolve, 4000);
    }
  });
}

interface RecLike {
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

function MicOnIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="2" y1="2" x2="22" y2="22" />
      <path d="M12 2a3 3 0 0 0-3 3v5.5" />
      <path d="M19 10v2a7 7 0 0 1-.46 2.55" />
      <path d="M12 19a7 7 0 0 1-7-7v-2" />
      <path d="M8.6 19.6A7 7 0 0 0 19 12" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function createRec(onTranscript: (text: string) => void): RecLike | null {
  const w = window as unknown as { SpeechRecognition?: new () => RecLike };
  if (!w.SpeechRecognition) return null;
  const rec = new w.SpeechRecognition();
  rec.continuous = true;
  rec.interimResults = false;
  rec.lang = "en-US";
  rec.onresult = (event) => {
    const last = event.results[event.results.length - 1];
    const transcript = last?.[0]?.transcript?.trim() ?? "";
    if (transcript) onTranscript(transcript);
  };
  rec.onerror = () => undefined;
  rec.onend = () => undefined;
  return rec;
}

export function VoiceDock({ question }: { question: Question }) {
  const [open, setOpen] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [log, setLog] = useState<Array<{ who: "user" | "mochi"; text: string }>>([]);
  const [level, setLevel] = useState(0);
  const recRef = useRef<RecLike | null>(null);
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hasRec, setHasRec] = useState(false);
  const [mode, setMode] = useState<AppMode>(() => getMode());
  const micEnabled = mode === "guided";

  useEffect(() => {
    const sync = () => setMode(getMode());
    window.addEventListener("mow-mode-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("mow-mode-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const lastUserRef = useRef("");
  const pendingQRef = useRef<string | null>(null);
  const launch = useJudgeStore((s) => s.launch);
  const snapshot = useJudgeStore((s) => s.snapshot);
  const outcomes = useJudgeStore((s) => s.outcomes);
  const judgeMode = useJudgeStore((s) => s.mode);
  const prevOutcomeLen = useRef(0);
  const autoReportRef = useRef(0);
  const router = useRouter();

  useEffect(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
  }, []);



  const aiFix = async () => {
    const lang = snapshot.lang === "c" ? "c" : "cpp";
    const src = snapshot.source;
    if (!src.trim()) {
      await say("There's nothing in the editor yet — write some code first.");
      return;
    }
    try {
      const engine = await ensureEngine();
      const prompt =
        `You are a coding tutor. The student's ${lang} code is:\n${src.slice(0, 1500)}\n\n` +
        `Problem: ${question.title}. Return ONLY fixed code in a single fenced block.`;
      const reply = await engine.generate(
        [{ role: "user", content: prompt }] as LLMChatMessage[],
        { maxTokens: 600, temperature: 0.2, topP: 0.9, stop: [] },
      );
      const fence = reply.match(/```(?:cpp|c)?\s*([\s\S]*?)```/);
      const fixed = (fence ? fence[1]! : reply).trim();
      if (fixed.length > 20) {
        useJudgeStore.getState().propose({ lang, source: fixed });
        await say("I've written the corrections to your editor — review and accept them.");
      } else {
        await say("I couldn't produce a clean fix — let me run your tests first.");
      }
    } catch {
      await say("The model isn't loaded, but I can still run your tests.");
    }
  };

  const respond = async (text: string): Promise<void> => {
    const lower = text.toLowerCase();
    if (/check|valid|review|is my code/.test(lower)) {
      await launch("run", question, ANON_USER_ID);
      await say("I'll validate your code by running your visible tests.");
      return;
    }
    if (/fix it|correct|make it work|edit my code/.test(lower)) {
      await aiFix();
      return;
    }
    if (/^y(es)?$/i.test(text)) {
      const targetLang = "cpp";
      const src = question.solution.code[targetLang] ?? "";
      useJudgeStore.getState().propose({ lang: targetLang, source: src });
      await say("Reference solution sent to your editor.");
      return;
    }
    const match = matchVoiceCommand(text);
    if (match.command) {
      switch (match.command) {
        case "hint":
        case "stuck":
        case "approach": {
          const next = nextHintLevel(level);
          setLevel(next);
          const hint = hintCard(question, next);
          await say(hint ?? "Try the next step on your own.");
          return;
        }
        case "why":
          await say("Compare what your program printed with the expected output — the failing visible case tells you which input broke.");
          return;
        case "code": {
          const lang = snapshot.lang === "c" ? "c" : "cpp";
          const src = question.solution.code[lang] ?? "";
          useJudgeStore.getState().propose({ lang, source: src });
          await say("Reference solution written to your editor.");
          return;
        }
        case "run":
          await launch("run", question, ANON_USER_ID);
          await say("Running your visible tests now.");
          return;
        case "submit":
          await launch("submit", question, ANON_USER_ID);
          await say("Submitting all tests now.");
          return;
        case "question": {
          const frame = question.statement.markdown.split("\n")[0] ?? "";
          const constraints = (question.constraints ?? []).slice(0, 2).join(" ");
          await say(`Here's the whole question: ${frame}. Keep in mind: ${constraints}.`);
          return;
        }
        case "repeat": {
          const frame = question.statement.markdown.split("\n")[0] ?? "";
          await say(`Let me go again, a little slower: ${frame}`);
          return;
        }
        default: {
          await say("Got it. Try 'hint', 'run it', or 'done'.");
          return;
        }
      }
    }

    try {
      const engine = await ensureEngine();
      const prompt = `You are Mochi, a concise tutor. Answer in at most 2 short sentences, by voice.\n\nStudent: ${text}\nMochi:`;
      const reply = await engine.generate(
        [{ role: "user", content: prompt }] as LLMChatMessage[],
        { maxTokens: 128, temperature: 0.3, topP: 0.9, stop: [] },
      );
      await say(reply.trim().replace(/<think>[\s\S]*?<\/think>/g, ""));
    } catch (error) {
      await say(
        error instanceof EngineUnavailable
          ? "The model isn't loaded, but I'm here — try 'hint' or 'run it'."
          : "I had trouble with that — try a command like 'hint'.",
      );
    }
  };

  const say = async (text: string) => {
    setLog((l) => [...l.slice(-8), { who: "mochi", text }]);
    if (mode !== "guided") return; // TTS only in Guided; text/Simple are silent
    setSpeaking(true);
    try {
      await speak(text);
    } finally {
      setSpeaking(false);
    }
  };

  // After a Submit, give a spoken score with strengths/weaknesses.
  useEffect(() => {
    if (outcomes.length <= prevOutcomeLen.current) return;
    prevOutcomeLen.current = outcomes.length;
    if (judgeMode !== "submit") return;
    const total = Math.max(1, outcomes.length);
    const passed = outcomes.filter((o) => o.passed).length;
    const score = Math.round((100 * passed) / total);
    const failed = outcomes.filter((o) => !o.passed);
    const weak = [...new Set(failed.map((o) => o.result.verdict))].join(", ") || "none";
    void say(
      `You scored ${score} out of 100. You passed ${passed} of ${total} tests. Strong points: your accepted cases. Areas to improve: ${weak}. Keep going — review those failing cases.`,
    );
    if (passed === total && autoReportRef.current !== outcomes.length) {
      autoReportRef.current = outcomes.length;
      router.push(`/learn/${question.slug}/report`);
    }
  }, [outcomes, judgeMode]);



  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      recRef.current?.stop();
      setListening(false);
    } else {
      try {
        recRef.current?.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    }
  };

  const reconnectMic = () => {
    if (!recRef.current) return;
    try {
      recRef.current.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handlePendingAnswer = (q: string, answer: string) => {
    const lowerQ = q.toLowerCase();
    const lowerA = answer.toLowerCase();
    pendingQRef.current = null;
    if (/empty|nothing|output|result|edge|input/.test(lowerQ)) {
      if (/blank|nothing|empty|zero|space|no output|no char|character/i.test(lowerA)) {
        void say("That's right — an empty input means there's nothing to print.");
      } else {
        void say("Almost — think again about what an empty input should produce.");
      }
      return;
    }
    void say("Good thinking — let's keep going.");
  };

  const acceptUser = (text: string) => {
    const t = text.trim();
    if (!t || isFiller(t)) return;
    if (lastUserRef.current && lastUserRef.current.toLowerCase() === t.toLowerCase()) {
      void say("You said that already — I've got it.");
      return;
    }
    lastUserRef.current = t;
    setLog((l) => [...l, { who: "user", text: t }]);
    if (pendingQRef.current) {
      handlePendingAnswer(pendingQRef.current, t);
      return;
    }
    void (async () => {
      setBusy(true);
      try {
        await respond(t);
      } finally {
        setBusy(false);
      }
    })();
  };

  // Spontaneous comprehension questions while coding.
  useEffect(() => {
    let index = 0;
    const questions = question.tutorScript.conceptCheck;
    if (questions.length === 0) return;
    const timer = window.setInterval(() => {
      if (mode !== "guided" || busy || speaking) return;
      pendingQRef.current = questions[index % questions.length]!;
      void say(questions[index % questions.length]!);
      index += 1;
    }, 90_000);
    return () => window.clearInterval(timer);
  }, [mode]);

  // Voice input (guided only) — start listening when available.
  useEffect(() => {
    if (mode !== "guided") return;
    const rec = createRec((text) => acceptUser(text));
    if (!rec) return;
    recRef.current = rec;

    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRestart = () => {
      if (restartTimer !== null) clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (muted) return;
        try {
          rec.start();
          setListening(true);
        } catch {
          setListening(false);
        }
      }, 600);
    };
    rec.onerror = () => {
      setListening(false);
      scheduleRestart();
    };
    rec.onend = () => {
      setListening(false);
      scheduleRestart();
    };

    window.setTimeout(() => {
      setHasRec(true);
      try {
        rec.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    }, 0);
    return () => {
      if (restartTimer !== null) clearTimeout(restartTimer);
      rec.abort();
    };
  }, [mode]);

  const submit = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    acceptUser(text);
  };

  if (mode === "simple") return null;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="liquid-glass fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full px-4 py-2 text-sm text-foreground shadow-xl"
      >
        <Mochi variant="curl" size={22} className="text-accent" /> Mochi
      </button>
    );
  }

  return (
    <div className="liquid-glass fixed bottom-4 right-4 z-40 flex w-80 flex-col overflow-hidden rounded-2xl shadow-2xl">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Mochi variant="curl" size={24} className="text-accent" />
        <span className="text-sm font-medium text-foreground">Mochi</span>
        {speaking && (
          <span className="flex h-4 items-end gap-0.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-1 rounded-full bg-accent" style={{ animation: `mochi-wave 0.6s ${i * 0.1}s infinite alternate` }} />
            ))}
            <style>{`@keyframes mochi-wave { from { height: 3px; } to { height: 14px; } }`}</style>
          </span>
        )}
        {micEnabled && (
          <>
            <span className={"size-2 rounded-full " + (listening ? "animate-pulse bg-success" : "bg-muted")} title={listening ? "listening" : "mic off"} />
            <button
              onClick={toggleMute}
              className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground"
              title={muted ? "Unmute mic" : "Mute mic"}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              aria-pressed={muted}
            >
              {muted ? <MicOffIcon /> : <MicOnIcon />}
            </button>
            {!listening && hasRec && !muted && (
              <button
                onClick={reconnectMic}
                className="rounded-md border border-border px-1.5 text-xs text-foreground"
                title="Reconnect mic"
              >
                Reconnect
              </button>
            )}
          </>
        )}
        {judgeMode === "submit" && outcomes.length > 0 && (
          <Link
            href={`/learn/${question.slug}/report`}
            className="rounded-md border border-border px-1.5 text-xs text-foreground transition-colors hover:bg-surface-2"
            title="Open submission report"
          >
            📄
          </Link>
        )}
        <button onClick={() => setOpen(false)} className="ml-auto rounded-md px-2 text-xs text-muted-foreground hover:text-foreground">
          ✕
        </button>
      </div>

      <div className="max-h-64 min-h-24 space-y-2 overflow-y-auto px-3 py-2">
        {log.length === 0 && (
          <p className="text-[11px] text-muted-foreground">Ask me anything by voice or text — I’ll answer out loud.</p>
        )}
        {log.map((entry, i) => (
          <div
            key={i}
            className={
              "rounded-xl px-2.5 py-1.5 text-[13px] leading-relaxed " +
              (entry.who === "user" ? "ml-6 bg-surface-2 text-foreground" : "mr-6 border border-border bg-surface text-foreground/90")
            }
          >
            {entry.text}
          </div>
        ))}
      </div>

      <div className="border-t border-border p-2">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
            placeholder="Write your doubt…"
            className="min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          <button onClick={() => void submit()} disabled={busy} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50">
            Ask
          </button>
        </div>
      </div>
    </div>
  );
}

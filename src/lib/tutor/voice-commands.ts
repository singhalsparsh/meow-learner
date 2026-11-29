/**
 * Phase 4 — deterministic voice command grammar. Matched before any model call,
 * so commands are instant and identical every time. Silence and Mochi's own
 * name never trigger a command; near-misses are handled explicitly.
 */
export type VoiceCommand =
  | "stuck"
  | "hint"
  | "repeat"
  | "question"
  | "example"
  | "run"
  | "submit"
  | "why"
  | "approach"
  | "code"
  | "read-code"
  | "stop"
  | "done"
  | "quiz";

export interface CommandMatch {
  command: VoiceCommand | null;
  confidence: number;
}

const NAME_RE = /\bmochi\b/i;

function isSilence(text: string): boolean {
  return text.trim().length === 0;
}

function containsNameOnly(text: string): boolean {
  return NAME_RE.test(text) && text.trim().replace(NAME_RE, "").trim().length === 0;
}

export function matchVoiceCommand(transcript: string): CommandMatch {
  const text = transcript.trim();
  if (isSilence(text) || containsNameOnly(text)) {
    return { command: null, confidence: 0 };
  }

  const lower = text.toLowerCase();

  // stuck — but not "stuck in traffic"
  if (
    /(?:^|\b)(?:i'm|i am|feel|getting|am) stuck\b/.test(lower) ||
    /^stuck$/i.test(lower) ||
    /^(?:help|no idea|i don't get it)$/.test(lower)
  ) {
    return { command: "stuck", confidence: 0.95 };
  }

  if (/\bhint\b|\bnext hint\b/.test(lower)) {
    return { command: "hint", confidence: 0.9 };
  }

  if (/\b(?:whole|entire|full) question\b|\bexplain the (?:whole )?question\b/.test(lower)) {
    return { command: "question", confidence: 0.9 };
  }

  if (/\brepeat\b|\bslower\b|\bread it again\b|\bexplain again\b|\bre-explain\b|\bagain\b/.test(lower)) {
    return { command: "repeat", confidence: 0.9 };
  }

  if (/\bexample two\b|\bnext example\b|\bexample\b/.test(lower)) {
    return { command: "example", confidence: 0.85 };
  }

  if (/\brun it\b|\btest it\b|\bcheck my code\b/.test(lower)) {
    return { command: "run", confidence: 0.95 };
  }

  if (/\bsubmit\b/.test(lower)) {
    return { command: "submit", confidence: 0.95 };
  }

  if (/\bwhy did it fail\b|\bwhat went wrong\b|\bwhy\b/.test(lower)) {
    return { command: "why", confidence: 0.9 };
  }

  if (/\bwhat's the approach\b|\bapproach\b/.test(lower)) {
    return { command: "approach", confidence: 0.85 };
  }

  if (/\bread my code\b|\bread my solution\b/.test(lower)) {
    return { command: "read-code", confidence: 0.9 };
  }

  if (/\bshow me the code\b|\bgive up\b|\bwrite the code\b|\bcode\b/.test(lower)) {
    return { command: "code", confidence: 0.9 };
  }

  if (/\bstop\b|\bquiet\b|\bpause\b/.test(lower)) {
    return { command: "stop", confidence: 0.9 };
  }

  if (/\bi'm done\b|\bnext problem\b|\bdone\b/.test(lower)) {
    return { command: "done", confidence: 0.9 };
  }

  if (/\bquiz me\b|\bquiz\b/.test(lower)) {
    return { command: "quiz", confidence: 0.9 };
  }

  return { command: null, confidence: 0.2 };
}

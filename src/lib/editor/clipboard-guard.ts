"use client";

/**
 * Clipboard guard for the code editor.
 *
 * Source of truth is an *internal* token, never the OS clipboard:
 *  - On copy/cut we store the payload plus a short-lived HMAC-signed grant
 *    (keyed with a server-provided per-session secret).
 *  - On paste we only allow the event if its clipboard payload equals the
 *    stored grant's payload and the grant has not expired.
 *
 * Everything else is tamper evidence: prototype value-setters (textarea value,
 * innerHTML, textContent) are patched to revert+log writes inside the editor
 * subtree; document.execCommand / navigator.clipboard / DataTransfer are
 * intercepted for logging; paste/drop/dragstart/middle-click and
 * `beforeinput` `insertFromPaste` are gated on the token. This is gating +
 * tamper-evidence — it does not pretend to defeat an adversary with DevTools.
 */

const COPY_TTL_MS = 5 * 60 * 1000;

interface Grant {
  payload: string;
  issuedAt: number;
  expiresAt: number;
  mac: string;
}

interface GuardStats {
  allowed: number;
  blocked: number;
  flagged: number;
}

interface LogEntry {
  at: number;
  kind: string;
  detail?: string;
}

let secret: string | null = null;
let secretSource: "server" | "local" | null = null;
let lastGrant: Grant | null = null;

const stats: GuardStats = { allowed: 0, blocked: 0, flagged: 0 };
const logs: LogEntry[] = [];
const MAX_LOGS = 80;

const editorRoots = new Set<Element>();

function isInsideEditor(node: Node | null): boolean {
  if (!node) return false;
  for (const root of editorRoots) {
    if (root === node || root.contains(node)) return true;
  }
  return false;
}

export function registerEditorRoot(root: Element): void {
  editorRoots.add(root);
}

export function unregisterEditorRoot(root: Element): void {
  editorRoots.delete(root);
}

function record(kind: string, detail?: string): void {
  logs.push({ at: Date.now(), kind, detail });
  if (logs.length > MAX_LOGS) logs.shift();
  if (process.env.NODE_ENV !== "production") console.info("[clipboard-guard]", kind, detail ?? "");
}

function flag(reason: string, stack?: string): void {
  stats.flagged += 1;
  record("flag", `${reason}${stack ? ` @ ${stack}` : ""}`);
}

let secretInFlight: Promise<void> | null = null;

async function ensureSecret(): Promise<void> {
  if (secret) return;
  if (secretInFlight) return secretInFlight;
  secretInFlight = (async () => {
    try {
      // The /api/session-secret route was removed (unauthenticated endpoint in
      // production). Production/deployed builds use the local signer; a future
      // server secret would have to live behind auth.
      const res = await fetch("/api/session-secret", { cache: "no-store" });
      if (res.ok && !res.url.includes("404")) {
        const data = (await res.json()) as { secret?: string };
        if (data.secret) {
          secret = data.secret;
          secretSource = "server";
          return;
        }
      }
    } catch {
      // network/offline — fall through to a local signer
    }
    secret = crypto.randomUUID() + crypto.randomUUID();
    secretSource = "local";
  })();
  await secretInFlight;
}

async function signMac(payload: string, issuedAt: number, expiresAt: number): Promise<string> {
  await ensureSecret();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret as string),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const data = new TextEncoder().encode(`${issuedAt}|${expiresAt}|${payload}`);
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyMac(grant: Grant): Promise<boolean> {
  const expected = await signMac(grant.payload, grant.issuedAt, grant.expiresAt);
  if (expected.length !== grant.mac.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ grant.mac.charCodeAt(i);
  }
  return diff === 0;
}

/** Record an in-editor copy/cut so a later paste of the same payload is allowed. */
export async function recordCopy(payload: string): Promise<void> {
  if (!payload) return;
  const issuedAt = Date.now();
  const expiresAt = issuedAt + COPY_TTL_MS;
  const mac = await signMac(payload, issuedAt, expiresAt);
  lastGrant = { payload, issuedAt, expiresAt, mac };
}

/** Gate: allow only if the payload matches the stored grant and it is unexpired. */
export function verifyPaste(payload: string): { ok: boolean; reason?: string } {
  const grant = lastGrant;
  if (!grant) return { ok: false, reason: "no-grant" };
  if (Date.now() > grant.expiresAt) return { ok: false, reason: "grant-expired" };
  if (grant.payload !== payload) return { ok: false, reason: "payload-mismatch" };
  // Integrity check in the background: if the stored token was tampered with,
  // flag it (evidence), while the gate decision above already used payload+expiry.
  void verifyMac(grant).then((valid) => {
    if (!valid) flag("mac-mismatch");
  });
  stats.allowed += 1;
  return { ok: true };
}

const TAMPER_REASONS = new Set([
  "payload-mismatch",
  "beforeinput-insertFromPaste",
  "execCommand-paste",
  "drop",
  "dragstart",
  "auxclick-middle",
]);

export function blockPaste(reason: string, stack?: string): void {
  stats.blocked += 1;
  record("block", reason);
  if (TAMPER_REASONS.has(reason)) flag(reason, stack);
}

/** Patch DOM value-setters and clipboard APIs once for tamper detection. */
export function installGlobalGuards(): void {
  if ((installGlobalGuards as { installed?: boolean }).installed) return;
  (installGlobalGuards as { installed?: boolean }).installed = true;

  const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  if (valueDescriptor?.set) {
    Object.defineProperty(HTMLTextAreaElement.prototype, "value", {
      configurable: true,
      enumerable: valueDescriptor.enumerable,
      get: function (this: HTMLTextAreaElement) {
        return (valueDescriptor.get as () => string).call(this);
      },
      set: function (this: HTMLTextAreaElement, value: string) {
        if (isInsideEditor(this)) {
          const prev = (valueDescriptor.get as () => string).call(this);
          flag("value-injection", new Error().stack);
          (valueDescriptor.set as (v: string) => void).call(this, prev);
          return;
        }
        (valueDescriptor.set as (v: string) => void).call(this, value);
      },
    });
  }

  const htmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
  if (htmlDescriptor?.set) {
    Object.defineProperty(Element.prototype, "innerHTML", {
      configurable: true,
      enumerable: htmlDescriptor.enumerable,
      get: function (this: Element) {
        return (htmlDescriptor.get as () => string).call(this);
      },
      set: function (this: Element, value: string) {
        if (isInsideEditor(this)) {
          const prev = (htmlDescriptor.get as () => string).call(this);
          if (value !== "") {
            flag("innerHTML-injection", new Error().stack);
            (htmlDescriptor.set as (v: string) => void).call(this, prev);
            return;
          }
          record("innerHTML-clear");
        }
        (htmlDescriptor.set as (v: string) => void).call(this, value);
      },
    });
  }

  const textDescriptor = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (textDescriptor?.set) {
    Object.defineProperty(Node.prototype, "textContent", {
      configurable: true,
      enumerable: textDescriptor.enumerable,
      get: function (this: Node) {
        return (textDescriptor.get as () => string | null).call(this);
      },
      set: function (this: Node, value: string | null) {
        if (isInsideEditor(this)) {
          const prev = (textDescriptor.get as () => string | null).call(this);
          if (value !== null && value !== "") {
            flag("textContent-injection", new Error().stack);
            (textDescriptor.set as (v: string | null) => void).call(this, prev);
            return;
          }
          record("textContent-clear");
        }
        (textDescriptor.set as (v: string | null) => void).call(this, value);
      },
    });
  }

  const originalExecCommand = document.execCommand.bind(document);
  document.execCommand = ((commandId: string, showUI?: boolean, value?: string) => {
    record("execCommand", commandId);
    if (commandId.toLowerCase() === "paste") {
      flag("execCommand-paste", new Error().stack);
      return false;
    }
    return originalExecCommand(commandId, showUI, value) as boolean;
  }) as typeof document.execCommand;

  const clipboard = navigator.clipboard;
  if (clipboard) {
    const originalRead = clipboard.readText.bind(clipboard);
    const originalWrite = clipboard.writeText.bind(clipboard);
    Object.defineProperty(clipboard, "readText", {
      configurable: true,
      value: (() => {
        record("clipboard.readText");
        return originalRead();
      }) as typeof clipboard.readText,
    });
    Object.defineProperty(clipboard, "writeText", {
      configurable: true,
      value: ((data: string) => {
        record("clipboard.writeText");
        return originalWrite(data);
      }) as typeof clipboard.writeText,
    });
  }

  const BaseDataTransfer = window.DataTransfer;
  class GuardedDataTransfer extends BaseDataTransfer {
    constructor() {
      super();
      flag("dataTransfer-construction", new Error().stack);
    }
  }
  Object.defineProperty(window, "DataTransfer", {
    configurable: true,
    value: GuardedDataTransfer,
  });
}

export function statsSnapshot(): Readonly<GuardStats> {
  return { ...stats };
}

export function logsSnapshot(): ReadonlyArray<LogEntry> {
  return logs.slice();
}

export function secretSourceLabel(): string | null {
  return secretSource;
}

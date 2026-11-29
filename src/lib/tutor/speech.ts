/**
 * Helpers for spoken text: make numbers and punctuation readable by TTS, and
 * detect code-looking replies so we never read solution code out loud.
 */

const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function numberWords(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n > 999999) return String(n);
  if (n < 10) return ONES[n] ?? String(n);
  if (n < 20) return TEENS[n - 10] ?? String(n);
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return TENS[t] + (o ? " " + ONES[o] : "");
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return ONES[h] + " hundred" + (rest ? " " + numberWords(rest) : "");
  }
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  return numberWords(thousands) + " thousand" + (rest ? " " + numberWords(rest) : "");
}

export function speakable(text: string): string {
  return text
    .replace(/\n+/g, " . ")
    .replace(/(\d)\1{3,}/g, (match) => {
      const digit = Number(match[0]);
      return `${match.length} ${DIGIT_WORDS[digit] ?? match[0]}s`;
    })
    .replace(/\d+/g, (digits) => {
      const n = Number(digits);
      if (Number.isSafeInteger(n)) return numberWords(n);
      return digits.split("").map((d) => DIGIT_WORDS[Number(d)] ?? d).join(" ");
    })
    .replace(/([“”"',().;:!?])/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();
}

const FILLER_RE =
  /^(?:uh|um|hmm|hmmm|erm|er|like|okay|ok|well|so|aah|mhm|mmm|huh|i mean|you know|basically|actually|let me think)[\s,.!?]*$/i;

export function isFiller(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (FILLER_RE.test(t)) return true;
  return t.split(/\s+/).length < 3;
}

export function looksLikeCode(text: string): boolean {
  const fences = (text.match(/```/g) ?? []).length;
  if (fences >= 2) return true;
  return /\b(int|void|return|#include|vector|class|printf|cout|using namespace)\b/.test(text) &&
    /[{};]/.test(text);
}

export function safeSpoken(text: string): string {
  const trimmed = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (looksLikeCode(trimmed)) {
    return "I've placed the solution in your editor — I won't read code out loud.";
  }
  return speakable(trimmed);
}

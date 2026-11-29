/**
 * Helpers for spoken text: make numbers and punctuation readable by TTS, and
 * detect code-looking replies so we never read solution code out loud.
 */

const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

export function speakable(text: string): string {
  return text
    .replace(/\n/g, " ")
    .replace(/\d+/g, (digits) =>
      digits.split("").map((d) => DIGIT_WORDS[Number(d)] ?? d).join(" "),
    )
    .replace(/([“”"',().;:!?])/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();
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

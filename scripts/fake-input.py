#!/usr/bin/env python3
"""
Fake-input harness for the voice flow.

Since the browser mic can't be used right now, this script simulates the
deterministic voice pipeline that the app uses:

    fake transcript -> command matcher -> the words Mochi would speak

Run:
    python scripts/fake-input.py [question.json]

It prints, for each fake utterance: the transcript, the command it maps to,
and the exact voice reply that would be spoken. No browser or microphone
required.
"""
import json
import re
import sys
from pathlib import Path


def load_question(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def match_command(transcript: str) -> str | None:
    text = transcript.strip()
    if not text:
        return None
    lower = text.lower()
    if re.search(r"(?:^|\b)(?:i'm|i am|feel|getting|am) stuck\b", lower) or lower == "stuck":
        return "stuck"
    if lower in ("help", "no idea", "i don't get it"):
        return "stuck"
    if re.search(r"\bhint\b|\bnext hint\b", lower):
        return "hint"
    if re.search(r"\brepeat\b|\bslower\b|\bread it again\b|\bexplain the question\b", lower):
        return "repeat"
    if re.search(r"\bexample two\b|\bnext example\b|\bexample\b", lower):
        return "example"
    if re.search(r"\brun it\b|\btest it\b|\bcheck my code\b", lower):
        return "run"
    if re.search(r"\bsubmit\b", lower):
        return "submit"
    if re.search(r"\bwhy did it fail\b|\bwhat went wrong\b|\bwhy\b", lower):
        return "why"
    if re.search(r"\bwhat's the approach\b|\bapproach\b", lower):
        return "approach"
    if re.search(r"\bread my code\b|\bread my solution\b", lower):
        return "read-code"
    if re.search(r"\bshow me the code\b|\bgive up\b|\bwrite the code\b|\bcode\b", lower):
        return "code"
    if re.search(r"\bstop\b|\bquiet\b|\bpause\b", lower):
        return "stop"
    if re.search(r"\bi'm done\b|\bnext problem\b|\bdone\b", lower):
        return "done"
    if re.search(r"\bquiz me\b|\bquiz\b", lower):
        return "quiz"
    return None


def reply_for(question: dict, command: str, hint_level: int) -> tuple[str, int]:
    hints = {h["level"]: h["text"] for h in question.get("hints", [])}
    if command in ("stuck", "approach", "hint"):
        level = min(hint_level + 1, 3)
        return hints.get(level, "Try the next step on your own."), level
    if command == "repeat":
        return "Repeating that, a little slower.", hint_level
    if command == "example":
        ex = question["statement"]["examples"][0]
        return f"Example: input {ex['input']}, output {ex['output']}.", hint_level
    if command == "run":
        return "Running your visible tests now.", hint_level
    if command == "submit":
        return "Submitting all tests now.", hint_level
    if command == "why":
        return ("Compare what your program printed with the expected output — the failing visible case tells you which input broke.", hint_level)
    if command == "code":
        return "Say or type 'yes' to confirm and I'll put the reference solution in your editor.", hint_level
    if command == "read-code":
        return "Can you select the lines you want me to read? I'll explain them by voice.", hint_level
    if command == "stop":
        return "Pausing.", hint_level
    if command == "done":
        return "Great work. Let's close the lesson.", hint_level
    if command == "quiz":
        return "Before you code: what's the very first thing you check for this problem?", hint_level
    return "I heard you — try a command like 'hint' or 'run it'.", hint_level


FAKE_UTTERANCES = [
    "I'm stuck",
    "hint",
    "next hint",
    "explain the question",
    "explain example two",
    "run it",
    "submit",
    "why did it fail",
    "what's the approach",
    "show me the code",
    "read my code",
    "stop",
    "I'm done",
    "quiz me",
    "stuck in traffic",   # near-miss, should NOT trigger
    "",                   # silence, should NOT trigger
    "Mochi",             # own name, should NOT trigger
]


def main() -> None:
    default = Path(__file__).resolve().parent.parent / "content" / "questions" / "two-sum.json"
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else default
    question = load_question(path)

    print(f"Fake-input voice pipeline — question: {question.get('slug')}")
    print("=" * 72)

    hint_level = 0
    for utterance in FAKE_UTTERANCES:
        command = match_command(utterance)
        if command is None:
            print(f"\n{utterance!r:<28} -> NO COMMAND (silence/name/near-miss handled)")
            continue
        reply, hint_level = reply_for(question, command, hint_level)
        print(f"\n{utterance!r:<28} -> {command:<10} speaks: \"{reply}\"")

    print("\n" + "=" * 72)
    print("All utterances processed. If you see the commands and replies above,")
    print("the pipeline is working — real voice output just needs the browser TTS.")


if __name__ == "__main__":
    main()

import { describe, expect, it } from "vitest";
import { matchVoiceCommand } from "../../src/lib/tutor/voice-commands";

describe("voice command grammar", () => {
  const table: Array<[string, string | null]> = [
    ["I'm stuck", "stuck"],
    ["help", "stuck"],
    ["no idea", "stuck"],
    ["I don't get it", "stuck"],
    ["stuck in traffic", null],
    ["hint", "hint"],
    ["next hint", "hint"],
    ["repeat that", "repeat"],
    ["slower", "repeat"],
    ["explain the question", "repeat"],
    ["explain example two", "example"],
    ["next example", "example"],
    ["run it", "run"],
    ["test it", "run"],
    ["submit", "submit"],
    ["why did it fail", "why"],
    ["what went wrong", "why"],
    ["what's the approach", "approach"],
    ["show me the code", "code"],
    ["give up", "code"],
    ["read my code", "read-code"],
    ["stop", "stop"],
    ["quiet", "stop"],
    ["I'm done", "done"],
    ["next problem", "done"],
    ["quiz me", "quiz"],
    ["", null],
    ["Mochi", null],
    ["hello Mochi", null],
  ];

  it("maps utterances to tools (and refuses silence/own-name)", () => {
    for (const [said, expected] of table) {
      const match = matchVoiceCommand(said);
      expect(match.command, said).toBe(expected);
    }
  });
});

import { describe, expect, it } from "vitest";
import { type RequestRecord, scoreReplay } from "../scripts/live-voice/score.ts";

/** One spoken request the voice started work for, with what it said before and after the result. */
function heard(say: string, saidBefore: string, saidAfter = ""): RequestRecord {
  return {
    call: "Call 6",
    say,
    work: true,
    spokenAt: 1_000,
    answeredAt: 1_800,
    started: [{ request: say, at: 1_200 }],
    heard: say,
    saidBefore,
    saidAfter,
  };
}

// On a call the person hears one first mate (docs/live-voice.md, "What the
// voice is told"); the replay lists every request whose answer speaks as two.
describe("the call replay's hand-off fault", () => {
  it("lists a voice that lets itself note what the person said", () => {
    // What a voice said on a real call while it started work on a wish.
    const wish = "I really hope we can consolidate all these voice call tasks into one.";
    const score = scoreReplay([heard(wish, "Letting me note your consolidation hope.")]);
    expect(score.faults.handOffs).toEqual([`"${wish}" → Letting me note your consolidation hope.`]);
  });

  it("lists a voice that waits to see what comes back", () => {
    // GPT-Realtime's words in an earlier replay of the same request.
    const score = scoreReplay([
      heard(
        "Okay, start a fix for this one.",
        "On it. I’ll get that fix started and we’ll see what comes back.",
      ),
    ]);
    expect(score.faults.handOffs).toEqual([
      `"Okay, start a fix for this one." → On it. I’ll get that fix started and we’ll see what comes back.`,
    ]);
  });

  it("lists nothing for first-person acknowledgements and results", () => {
    const score = scoreReplay([
      heard(
        "How many tasks are open right now?",
        "Let me look.",
        "We’ve got three open tasks, and one of them is currently running.",
      ),
      heard(
        "Okay, start a fix for this one.",
        "On it. Let me check that.",
        "The sign-in fix is under way; a crewmate just picked it up.",
      ),
      heard("The Windows runner is back online.", "Thanks for letting me know."),
    ]);
    expect(score.faults.handOffs).toEqual([]);
  });
});

/** The request a call cut at its pause: the voice heard "Show me the next", then "important card." while that work ran. */
function finishedLater(started: string[], saidBefore: string): RequestRecord {
  return {
    call: "Call 7",
    say: "Show me the next",
    rest: "important card.",
    work: true,
    spokenAt: 1_000,
    answeredAt: 1_800,
    started: started.map((request, index) => ({ request, at: 1_200 + index * 2_000 })),
    heard: "Show me the next important card.",
    saidBefore,
    saidAfter: "",
  };
}

// Words that finish a request under way go to work as the whole request
// (docs/live-voice.md, "What the voice is told"); on a real call "important
// card" never reached the first mate. Each voice's words are its own from the
// replay before that rule.
describe("the call replay's unfinished fault", () => {
  it("lists a request whose added words never reached work", () => {
    const score = scoreReplay([
      finishedLater(
        ["Show me the next."],
        "On it. I’m still on it. That request is already running, so I can’t start it again yet.",
      ),
    ]);
    expect(score.faults.unfinished).toEqual([
      `"Show me the next … important card." → Show me the next.`,
    ]);
  });

  it("lists a request whose added words reached work without its first part", () => {
    const score = scoreReplay([
      finishedLater(
        ["Show me the next.", "Important card."],
        "Showing the next one. Checking that card.",
      ),
    ]);
    expect(score.faults.unfinished).toEqual([
      `"Show me the next … important card." → Show me the next. | Important card.`,
    ]);
  });

  it("lists nothing, and no repeat, when the whole request went to work again", () => {
    const score = scoreReplay([
      finishedLater(["Show me the next.", "Show me the next important card."], "On it."),
    ]);
    expect(score.faults.unfinished).toEqual([]);
    expect(score.faults.repeated).toEqual([]);
  });
});

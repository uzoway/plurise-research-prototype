import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unifiedDiff } from "../lib/diff.ts";
import {
  AGENT_MESSAGE,
  CANONICAL_AI_PATCH,
  INITIAL_CODE,
  PATCH_ID,
  TASK_PROMPT,
  TEST_CODE,
  patchForCondition,
} from "../lib/scenario.ts";
import { sessionReducer, startSession } from "../lib/session-state.ts";
import { at, run, types } from "./helpers.ts";

describe("condition parity", () => {
  it("both conditions reference the one canonical patch", () => {
    assert.equal(patchForCondition("human-gated"), CANONICAL_AI_PATCH);
    assert.equal(patchForCondition("agent-applied"), CANONICAL_AI_PATCH);
  });

  it("the working file is byte-identical once the patch has entered it", () => {
    const human = run(startSession("human-gated", "a", at(0)), { type: "APPLY_PATCH" });
    const agent = startSession("agent-applied", "b", at(0));

    assert.equal(human.implementationCode, agent.implementationCode);
    assert.equal(human.implementationCode, CANONICAL_AI_PATCH);
  });

  it("both conditions review the same diff", () => {
    assert.deepEqual(
      unifiedDiff(INITIAL_CODE, patchForCondition("human-gated")),
      unifiedDiff(INITIAL_CODE, patchForCondition("agent-applied")),
    );
  });

  it("agent messages differ only in tense, not in what they claim", () => {
    const strip = (text: string) => text.replace(/^I (prepared|added) /, "");

    assert.equal(strip(AGENT_MESSAGE["human-gated"]), strip(AGENT_MESSAGE["agent-applied"]));
  });

  it("the task and test file are shared constants", () => {
    assert.ok(TASK_PROMPT.includes("AbortSignal"));
    assert.ok(TEST_CODE.includes("aborts immediately during backoff"));
  });
});

describe("human-gated", () => {
  it("starts clean with the patch waiting", () => {
    const state = startSession("human-gated", "s", at(0));

    assert.equal(state.implementationCode, INITIAL_CODE);
    assert.equal(state.patchState, "ready");
    assert.deepEqual(types(state), ["session_started", "condition_assigned"]);
  });

  it("dismiss leaves the file alone and the patch can still be applied", () => {
    const dismissed = run(startSession("human-gated", "s", at(0)), { type: "DISMISS_PATCH" });

    assert.equal(dismissed.implementationCode, INITIAL_CODE);
    assert.equal(dismissed.patchState, "dismissed");

    const applied = run(dismissed, { type: "APPLY_PATCH" });
    const event = applied.events.at(-1);

    assert.equal(applied.implementationCode, CANONICAL_AI_PATCH);
    assert.equal(event?.actor, "developer");
    assert.equal(event?.detail?.afterDismissal, true);
    assert.equal(event?.detail?.patchId, PATCH_ID);
  });
});

describe("agent-applied", () => {
  it("starts with the patch already applied by the agent", () => {
    const state = startSession("agent-applied", "s", at(0));
    const applied = state.events.find((event) => event.type === "patch_applied");

    assert.equal(state.implementationCode, CANONICAL_AI_PATCH);
    assert.equal(state.patchState, "applied");
    assert.equal(applied?.actor, "agent");
    assert.equal(applied?.elapsedMs, 0);
  });

  it("has no gate: apply and dismiss do nothing", () => {
    const state = startSession("agent-applied", "s", at(0));

    assert.equal(run(state, { type: "APPLY_PATCH" }, { type: "DISMISS_PATCH" }), state);
  });
});

describe("clean sessions", () => {
  it("switching condition starts a clean trace", () => {
    const busy = run(startSession("human-gated", "a", at(0)), { type: "TOGGLE_DIFF" }, { type: "APPLY_PATCH" });
    const switched = sessionReducer(busy, {
      type: "START_SESSION",
      condition: "agent-applied",
      sessionId: "b",
      at: at(),
    });

    assert.deepEqual(types(switched), ["session_started", "condition_assigned", "patch_applied"]);
    assert.equal(switched.events[0].elapsedMs, 0);
    assert.equal(switched.runCount, 0);
  });

  it("reset clears code, tests, answers and events in the same condition", () => {
    const busy = run(
      startSession("human-gated", "a", at(0)),
      { type: "APPLY_PATCH" },
      { type: "EDIT_CODE", code: "edited" },
      { type: "START_TEST_RUN" },
      { type: "SET_PANEL_TAB", tab: "events" },
      { type: "OPEN_COMPREHENSION" },
      { type: "SUBMIT_COMPREHENSION", answer: "developer", confidence: 4 },
    );
    const reset = sessionReducer(busy, { type: "START_SESSION", condition: "human-gated", sessionId: "c", at: at() });

    assert.equal(reset.sessionId, "c");
    assert.equal(reset.stage, "workspace");
    assert.equal(reset.implementationCode, INITIAL_CODE);
    assert.equal(reset.patchState, "ready");
    assert.equal(reset.testStatus, "idle");
    assert.equal(reset.runCount, 0);
    assert.equal(reset.editorInputEvents, 0);
    assert.equal(reset.panelTab, "assistant");
    assert.equal(reset.activeFile, "retry.ts");
    assert.equal(reset.diffOpen, false);
    assert.equal(reset.comprehensionAnswer, null);
    assert.equal(reset.confidence, null);
    assert.deepEqual(types(reset), ["session_started", "condition_assigned"]);
  });
});

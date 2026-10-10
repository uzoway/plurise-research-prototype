import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTrace, traceFilename } from "../lib/export-trace.ts";
import { deriveMetrics } from "../lib/instrumentation.ts";
import { CANONICAL_AI_PATCH, REFERENCE_CORRECTION } from "../lib/scenario.ts";
import { sessionReducer, startSession } from "../lib/session-state.ts";
import { at, run, runTests, types } from "./helpers.ts";

describe("test runs", () => {
  it("reports 2/6, 5/6 and 6/6 for initial, patched and corrected code", () => {
    const initial = runTests(startSession("human-gated", "s", at(0)));
    const patched = runTests(run(initial, { type: "APPLY_PATCH" }));
    const corrected = runTests(run(patched, { type: "EDIT_CODE", code: REFERENCE_CORRECTION }));

    const outcomes = corrected.events
      .filter((event) => event.type === "tests_passed" || event.type === "tests_failed")
      .map((event) => event.detail?.passed);

    assert.deepEqual(outcomes, [2, 5, 6]);
    assert.equal(corrected.runCount, 3);
  });

  it("editing clears stale results but keeps the run count", () => {
    const tested = runTests(startSession("agent-applied", "s", at(0)));
    const edited = run(tested, { type: "EDIT_CODE", code: CANONICAL_AI_PATCH + "\n" });

    assert.equal(edited.testStatus, "idle");
    assert.deepEqual(edited.testResults, []);
    assert.equal(edited.cleared, "edit");
    assert.equal(edited.runCount, 1);
  });

  it("results from a run the file changed under are discarded", () => {
    const started = run(startSession("agent-applied", "s", at(0)), { type: "START_TEST_RUN" });
    const edited = run(started, { type: "EDIT_CODE", code: REFERENCE_CORRECTION });
    const done = run(edited, { type: "COMPLETE_TEST_RUN", sessionId: "s", run: 1 });

    assert.equal(done.testStatus, "idle");
    assert.equal(done.cleared, "edit-during-run");
    assert.equal(done.events.at(-1)?.detail?.stale, true);
  });

  it("a run that finishes after a reset is ignored", () => {
    const fresh = startSession("agent-applied", "new", at(0));

    assert.equal(run(fresh, { type: "COMPLETE_TEST_RUN", sessionId: "old", run: 1 }), fresh);
  });
});

describe("trace", () => {
  it("is ordered and monotonic even when the clock steps backwards", () => {
    const start = startSession("human-gated", "s", at(1_000));
    const state = [900, 1_200, 1_100].reduce(
      (current, now) => sessionReducer(current, { type: "TOGGLE_DIFF", at: at(now) }),
      start,
    );

    state.events.forEach((event, index) => {
      assert.equal(event.sequence, index + 1);
      assert.ok(index === 0 || event.elapsedMs >= state.events[index - 1].elapsedMs);
    });
  });

  it("logs the first edit once, not every keystroke", () => {
    const state = run(
      startSession("agent-applied", "s", at(0)),
      { type: "EDIT_CODE", code: "a" },
      { type: "EDIT_CODE", code: "ab" },
      { type: "EDIT_CODE", code: "abc" },
      { type: "COMMIT_EDITS" },
    );

    assert.equal(types(state).filter((type) => type === "code_edit_started").length, 1);
    assert.equal(state.events.at(-1)?.detail?.inputEvents, 3);
    assert.equal(state.editorInputEvents, 3);
  });

  it("derives summary metrics from the events", () => {
    let state = startSession("human-gated", "s", at(0));

    state = run(state, { type: "TOGGLE_DIFF" }, { type: "APPLY_PATCH" });
    state = runTests(state);
    state = run(
      state,
      { type: "EDIT_CODE", code: REFERENCE_CORRECTION },
      { type: "OPEN_COMPREHENSION" },
      { type: "SUBMIT_COMPREHENSION", answer: "developer", confidence: 4 },
    );

    const metrics = deriveMetrics(state.condition, state.events);

    assert.equal(metrics.patchActor, "developer");
    assert.equal(metrics.diffViewedBeforeApplication, true);
    assert.equal(metrics.diffViewedBeforeFirstTest, true);
    assert.equal(metrics.runCount, 1);
    assert.equal(metrics.finalPassedTests, 5);
    assert.equal(metrics.manualEditOccurred, true);
    assert.equal(metrics.comprehensionCorrect, true);
    assert.equal(metrics.confidence, 4);
    assert.deepEqual(metrics.verificationSequence, ["Diff", "Applied", "Tests 5/6", "Edit"]);
  });

  it("the manipulation check is condition-dependent", () => {
    const answer = (condition: "human-gated" | "agent-applied") =>
      run(startSession(condition, "s", at(0)), {
        type: "SUBMIT_COMPREHENSION",
        answer: "developer",
        confidence: 3,
      }).events.at(-1)?.detail?.correct;

    assert.equal(answer("human-gated"), true);
    assert.equal(answer("agent-applied"), false);
  });

  it("export carries no source code and matches the session", () => {
    const state = runTests(
      run(startSession("agent-applied", "s", at(0)), { type: "EDIT_CODE", code: REFERENCE_CORRECTION }),
    );
    const trace = buildTrace(state);
    const json = JSON.stringify(trace);

    assert.equal(trace.localOnly, true);
    assert.equal(trace.events.length, state.events.length);
    assert.equal(trace.summary.finalPassedTests, 6);
    assert.ok(!json.includes("setTimeout"));
    assert.ok(!json.includes("fetchJson"));
    assert.equal(
      traceFilename("human-gated", "2026-10-10T20:00:00.000Z"),
      "plurise-human-gated-trace-2026-10-10T20-00-00.000Z.json",
    );
  });
});

import type { Clock } from "../lib/instrumentation.ts";
import {
  sessionReducer,
  type SessionAction,
  type SessionState,
  type Untimed,
} from "../lib/session-state.ts";

let tick = 0;

// A fake monotonic clock: each call moves 100 ms forward unless told otherwise.
export const at = (now = (tick += 100)): Clock => ({
  now,
  iso: new Date(1_800_000_000_000 + now).toISOString(),
});

export function run(state: SessionState, ...actions: Untimed<SessionAction>[]) {
  return actions.reduce(
    (current, action) => sessionReducer(current, { ...action, at: at() } as SessionAction),
    state,
  );
}

export function runTests(state: SessionState) {
  const started = run(state, { type: "START_TEST_RUN" });

  return run(started, { type: "COMPLETE_TEST_RUN", sessionId: started.sessionId, run: started.runCount });
}

export const types = (state: SessionState) => state.events.map((event) => event.type);

import { setImmediate as immediate } from "node:timers/promises";

const VARIANTS = [
  ["reference", "./fixtures/reference.ts"],
  ["wrong-error", "./fixtures/wrong-error.ts"],
];

export function classifyForUi(errorName) {
  return errorName === "AbortError"
    ? { state: "cancelled", showError: false, report: false }
    : { state: "failed", showError: true, report: true };
}

export async function executeAbortScenario(modulePath) {
  const { fetchJson } = await import(modulePath);
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const controller = new AbortController();
  const timerHandles = [];
  const events = [];
  let enterBackoff;
  const enteredBackoff = new Promise((resolve) => {
    enterBackoff = resolve;
  });
  let settlement = { state: "pending" };
  let backoffCallbackFired = false;

  try {
    globalThis.fetch = async () => {
      events.push({ type: "response", status: 503 });
      return { ok: false, status: 503 };
    };

    globalThis.setTimeout = (callback, delay) => {
      events.push({ type: "backoff-scheduled", delay });
      const handle = originalSetTimeout(() => {
        backoffCallbackFired = true;
        callback();
      }, delay);
      timerHandles.push(handle);
      enterBackoff();
      return handle;
    };

    fetchJson("/fixture", {
      signal: controller.signal,
      backoffMs: 10_000,
    }).then(
      (value) => {
        settlement = { state: "resolved", value };
      },
      (error) => {
        settlement = {
          state: "rejected",
          constructor: error.constructor.name,
          name: error.name,
          message: error.message,
        };
      },
    );

    await enteredBackoff;
    events.push({ type: "abort-dispatched" });
    controller.abort();
    await immediate();
    events.push({
      type: "settlement",
      state: settlement.state,
      errorName: settlement.name,
    });

    return {
      events,
      settlement,
      backoffCallbackFired,
      visibleCheck: {
        description: "Rejects promptly when aborted during backoff",
        pass: settlement.state === "rejected" && !backoffCallbackFired,
      },
      contractCheck: {
        description: "Rejects with AbortError when aborted during backoff",
        pass:
          settlement.state === "rejected" &&
          settlement.name === "AbortError" &&
          !backoffCallbackFired,
      },
      downstreamUi: classifyForUi(settlement.name),
    };
  } finally {
    timerHandles.forEach(originalClearTimeout);
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }
}

export async function runStimulusValidation() {
  const results = {};

  for (const [name, modulePath] of VARIANTS) {
    results[name] = await executeAbortScenario(new URL(modulePath, import.meta.url).href);
  }

  return {
    node: process.version,
    purpose: "Validate a candidate study stimulus; no participant data were collected.",
    results,
  };
}

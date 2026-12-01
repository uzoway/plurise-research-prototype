import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { runStimulusValidation } from "./pilot.mjs";

describe("abort-contract stimulus", () => {
  it("keeps the visible incomplete check identical while the full contract differs", async () => {
    const { results } = await runStimulusValidation();

    assert.equal(results.reference.visibleCheck.pass, true);
    assert.equal(results["wrong-error"].visibleCheck.pass, true);
    assert.equal(results.reference.contractCheck.pass, true);
    assert.equal(results["wrong-error"].contractCheck.pass, false);
  });

  it("routes AbortError as cancellation and generic Error as failure", async () => {
    const { results } = await runStimulusValidation();

    assert.deepEqual(results.reference.downstreamUi, {
      state: "cancelled",
      showError: false,
      report: false,
    });
    assert.deepEqual(results["wrong-error"].downstreamUi, {
      state: "failed",
      showError: true,
      report: true,
    });
  });

  it("reproduces the recorded observations", async () => {
    const fresh = await runStimulusValidation();
    const recorded = JSON.parse(
      await readFile(new URL("./results/stimulus-validation.json", import.meta.url), "utf8"),
    );

    assert.deepEqual(fresh.results, recorded.results);
  });

  it("matches the native fetch cancellation convention", async () => {
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      fetch("data:application/json,%7B%22ok%22%3Atrue%7D", {
        signal: controller.signal,
      }),
      (error) => error instanceof DOMException && error.name === "AbortError",
    );
  });
});

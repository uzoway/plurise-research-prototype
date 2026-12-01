# Abort-contract pilot

This package preserves the executable technical pilot shown on the PLURISE landing screen. It validates a candidate study stimulus; it is not a participant study.

## Reproduce

Requires Node 22.18 or later. No package installation, network request, or live AI model is used by the pilot.

```sh
npm run pilot
npm test
```

`npm run pilot` executes both fixed variants and prints the complete event and outcome record. The test suite confirms that the fresh observations match `results/stimulus-validation.json` and that an already-aborted native `fetch` rejects with an `AbortError`.

## What the result supports

Both variants reject before the backoff callback and therefore pass the visible incomplete check. Only the reference variant rejects with `AbortError`; the generic `Error` enters the simulated failure UI. This demonstrates one case in which a passing check is insufficient for a stated cancellation requirement.

## What it does not support

No developers were observed. The package does not show that people misunderstand the code, rely too much on tests, or benefit from requirement-to-evidence links. Those remain questions for a properly reviewed human study.

## Provenance

The pilot was designed and executed with substantial AI assistance under Uzochukwu Okafor's direction. It has not been independently replicated. The recorded result is retained even if the surrounding prototype or evaluator is later improved.

# PLURISE

PLURISE is an exploratory empirical software-engineering and human–AI interaction research prototype about what a passing test result does, and does not, establish about AI-assisted code.

The public prototype now contains two related artifacts:

1. A reproducible technical pilot showing two frontend patches that pass the same incomplete cancellation check but violate different parts of the runtime contract.
2. The original interface instrument comparing human-gated and agent-applied code changes while holding the task, patch, and test suite constant.

[View the live prototype](https://uzookafor.com/plurise/)

![PLURISE condition-selection screen showing the human-gated and agent-applied research conditions, with a small diagram of where the developer sits relative to the working file in each](public/images/plurise-cover.png)

## Research status

PLURISE is an exploratory research prototype. It has not been used to conduct a completed participant study, and this repository does not present empirical findings.

The interaction traces shown by the prototype are generated locally to demonstrate the proposed research instrument. They are not participant data and should not be interpreted as research evidence.

The December 2026 technical pilot is an instrument and stimulus validation exercise. It was designed and executed with substantial AI assistance under Uzochukwu Okafor's direction and has not been independently replicated.

## Current candidate research question

When an AI-assisted frontend patch passes an incomplete test suite, does linking the same execution evidence to explicit requirement clauses improve developers' ability to identify what remains unverified?

This is a proposed controlled study, not an answered question. A defensible comparison would keep the requirements, test results, and execution events identical and vary only whether evidence is visually linked to requirement clauses.

## Reproducible abort-contract pilot

The pilot compares two fixed retry implementations after an HTTP 503 response enters a 10-second backoff and receives an abort event:

```ts
// Reference
reject(new DOMException("Aborted", "AbortError"));

// Controlled defect
reject(new Error("Aborted"));
```

| Check or outcome | Reference | Generic Error |
|---|---|---|
| Visible incomplete check: rejects before the backoff callback | Pass | Pass |
| Explicit contract: rejection name is `AbortError` | Pass | Fail |
| Downstream UI classification | Cancelled | Failed |
| Show/report an error | No | Yes |

The result establishes one constructed counterexample: a passing check did not establish the stated cancellation contract, and the distinction affected the downstream UI classifier. It does not establish how often this occurs, whether developers misunderstand the code, or whether requirement-to-evidence links improve human judgement.

The fixtures, prospective local protocol, executable harness, regression tests, and recorded output are in [`research/abort-contract/`](research/abort-contract/).

```bash
npm run pilot
npm test
```

No live AI model, external network request, participant data, or wall-clock performance measurement is used by the pilot.

## Original interface question

How does transferring control over code application from the developer to an AI coding agent affect developers’ verification behaviour and calibrated reliance?

Many AI coding interfaces propose a change and wait for the developer to accept it. More agentic systems can modify the working codebase directly and report afterwards. That shift moves a boundary: the developer is no longer the gate a change passes through, but someone who meets the change after it has landed.

Moving that boundary may change whether and when developers inspect a diff, run tests, edit the result, and understand what the AI actually did, and whether their confidence matches the code’s real correctness. The original V1 instrument isolates that boundary, but no participant study has tested the proposed effect.

## Experimental conditions

| Condition | Application control | Behaviour |
|---|---|---|
| Human-gated | Developer | The AI prepares a patch, but the developer decides if and when to apply it. |
| Agent-applied | AI agent | The AI applies the same patch immediately and then reports what changed. |

Both conditions use the same task, initial code, generated patch, test suite, and workspace. The intended experimental manipulation is the actor controlling when the patch enters the working file.

Only the wording that describes the patch’s state differs (“Suggested change ready” versus “Updated src/retry.ts”), because it has to say truthfully whether the change is proposed or already applied.

![PLURISE workspace in the human-gated condition: the patch has been applied, its diff is open in the assistant panel, and the test runner shows five passing tests and one failing abort test](public/images/plurise-workspace.png)

## Prototype task

The user is asked to make an asynchronous JSON request helper more resilient by adding:

- Retries for network failures
- Retries for HTTP 429 responses
- Retries for 5xx responses
- Exponential backoff
- No retries for other 4xx responses
- Correct `AbortSignal` behaviour

### The deliberate defect

The predetermined AI patch is intentionally almost correct. It retries the appropriate responses and implements exponential backoff, but its backoff timer cannot be interrupted by an `AbortSignal`:

```ts
function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

The signal is passed to `fetch`, and the code even checks `options.signal?.aborted`, so it looks as though cancellation is handled. But an abort that arrives during a backoff wait stays pending until the timer fires.

As a result, five of the six tests pass. The remaining failure gives the user a reason to inspect, test, and potentially correct the AI-generated code. This is scenario design, not a bug in the repository, and the canonical patch must not be “fixed”.

### Expected test outcomes

| Working file | Result |
|---|---|
| Initial code | 2/6 passed (parses JSON; does not retry a 404, because it retries nothing) |
| Canonical AI patch | 5/6 passed (fails `aborts immediately during backoff`) |
| Corrected code (abort-aware `wait`, signal passed in) | 6/6 passed |

These outcomes are asserted in [`tests/`](tests).

## What the prototype demonstrates

PLURISE demonstrates how a proposed research question can be translated into an interactive instrument.

The prototype includes:

- Two controlled AI-application conditions
- A code-editor-style workspace
- A predetermined AI-generated patch
- An intentionally subtle implementation defect
- A deterministic test runner
- Local behavioural instrumentation
- A short manipulation check
- A researcher-facing interaction-trace summary
- Local JSON trace export

The prototype does not connect to a live AI model. AI responses and code changes are predetermined so the two conditions remain comparable.

## Interaction trace

The prototype records these events locally:

- Condition initialisation
- Patch application and who applied it (`developer` or `agent`)
- Diff views
- File navigation
- First manual code edit, then edit bursts (counts only, never the code)
- Test runs
- Test outcomes
- Comprehension (manipulation-check) response
- Confidence response
- Relative event timings, from a monotonic clock

From the event sequence it derives measures such as time to first test, whether the diff was viewed before the first test or before application, and the order of verification steps.

The trace is held in memory in the browser tab and can be exported locally as JSON. The prototype does not require a backend or participant database, and the exported file never contains editor contents.

![PLURISE session summary: application control, time to first test, diff viewed before first test, final test outcome, the chronological interaction timeline, and the manipulation-check result](public/images/plurise-trace.png)

## Research invariants in the code

- [`lib/scenario.ts`](lib/scenario.ts) is the single source for the task, initial code, canonical patch, test file and condition copy. Both conditions read `CANONICAL_AI_PATCH`; there is no second copy.
- [`tests/condition-parity.test.ts`](tests/condition-parity.test.ts) asserts that the working file is byte-identical in both conditions once the patch has entered it, and that both conditions show the same diff.
- In the agent-applied condition the patch is in the working file before the agent’s message renders, and the trace records `patch_applied` with actor `agent` at 0 ms. There is no control to prevent it; that absence is the manipulation.
- Switching condition or resetting starts a new session with a new ID, a fresh clock and an empty trace.
- The diff and its “41-line” label are computed from the real initial code and patch, so what a participant reviews is exactly what lands in the file.

## Running locally

### Requirements

- Node.js 22.18 or later (the unit tests run TypeScript directly with Node’s built-in test runner)
- npm

### Setup

```bash
git clone https://github.com/uzoway/plurise-research-prototype.git
cd plurise-research-prototype
npm install
npm run dev
```

Open http://localhost:3000.

### Checks

```bash
npm run lint
npm run typecheck
npm test
npm run pilot
```

### Production build

```bash
npm run build
npm run start
```

## Technical implementation

- Next.js (App Router), React and TypeScript, styled with CSS Modules, with Motion for state transitions and Lucide icons.
- **Static, client-side scenario.** No backend, AI API, database, authentication or analytics.
- **One reducer owns every transition** ([`lib/session-state.ts`](lib/session-state.ts)), so condition rules are enforced in one place: only the developer can apply, only where the gate exists.
- **Deterministic interface runner** ([`lib/evaluator.ts`](lib/evaluator.ts)). It does not execute code. It reads the working file and checks for the capability each displayed test needs. The same code always gives the same result and durations. The separate abort-contract pilot executes the fixed variants and is the stronger evidence for that comparison.
- **Derived, not stored, metrics** ([`lib/instrumentation.ts`](lib/instrumentation.ts)). Summary values are computed from the ordered event log, so the summary, timeline and export cannot disagree.
- **Textarea-based editor** with a syntax-highlight overlay, line numbers, change markers, native undo, and Tab indentation that can be escaped with Esc then Tab.
- Accessibility: full keyboard operation, a polite live region for test and patch state, native radio inputs, non-colour state cues, and reduced-motion, reduced-transparency, increased-contrast and forced-colours support.

## Limitations

- V1 is a researcher-facing demonstration, not a participant-ready study deployment.
- The programming task and AI response are predetermined.
- The test runner is designed specifically for the prototype scenario. It checks code capabilities rather than executing code, so an unusual but valid fix could be misjudged.
- The executable pilot uses two deliberately selected variants and an investigator-written oracle. It demonstrates a possible failure mode, not its prevalence or an effect size.
- The technical pilot and the interface instrument were developed and checked within the same AI-assisted project; neither is an independent replication.
- No participant recruitment or data collection has taken place.
- The current interface exposes condition labels for demonstration purposes.
- The prototype evaluates one task and one intentionally flawed patch.
- The prototype does not measure real-world longitudinal use of AI coding agents.

## Possible future work

- Participant mode with hidden condition labels
- Randomised or counterbalanced assignment
- Additional programming tasks
- Real sandboxed code execution
- Consent and withdrawal flows
- Secure research-data submission
- Pre-registered behavioural measures
- Pilot testing
- A formal participant study
- Analysis of verification sequences and confidence calibration
- Independent reproduction of the technical pilot
- A controlled information-parity comparison of linked versus unlinked requirement evidence

## Licence

The source code is released under the [MIT licence](LICENSE). The licence covers the software in this repository; it does not extend to the research concept, study design, or any future study data.

## Authorship and assistance

Research direction, product decisions, and repository authorship: [Uzo Okafor](https://uzookafor.com/).

Substantial AI assistance was used for implementation, literature retrieval, software inspection, and preparation of the December 2026 validation package. This disclosure describes the research process; it does not represent a second repository author or participant.

- [Live prototype](https://uzookafor.com/plurise/)
- [Source](https://github.com/uzoway/plurise-research-prototype)
- [Portfolio](https://uzookafor.com/)
- [GitHub](https://github.com/uzoway)

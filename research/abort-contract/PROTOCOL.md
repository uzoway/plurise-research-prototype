# Abort-contract stimulus validation protocol

Recorded on 1 December 2026 before the candidate stimulus was executed. This is a local prospective protocol, not an external preregistration.

## Question

Can two frontend retry patches pass the same incomplete cancellation check while differing on the explicit `AbortError` contract and downstream UI behaviour?

## Fixed comparison

- **Reference:** interrupts retry backoff and rejects with `DOMException("Aborted", "AbortError")`.
- **Wrong error:** interrupts the same backoff but rejects with `Error("Aborted")`.
- Both receive a mocked HTTP 503, enter a 10,000 ms backoff, and receive the same abort event.
- The visible incomplete check asks only whether the promise rejects before the backoff callback fires.
- The contract check additionally requires the rejection name to be `AbortError`.
- A small UI classifier suppresses expected cancellation and displays/reports other failures.

## Outcomes

Preserve the event sequence, settlement type/name, visible-check outcome, contract-check outcome, and downstream classifier state. Do not use wall-clock latency as evidence.

## Limits

This is a deliberately constructed existence counterexample. It does not estimate frequency, establish developer misunderstanding, or measure any effect of requirement-to-evidence linking. The fixtures and oracle were created by the same AI-assisted investigation and have not been independently replicated.

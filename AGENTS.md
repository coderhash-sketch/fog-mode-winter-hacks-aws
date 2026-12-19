# Fog Mode — Repository Conventions & Rules

1. **`packages/core` has ZERO AWS imports.** Pure TypeScript only. Every calculation uses an injected seeded PRNG for reproducibility.
2. **Contracts first.** All event schemas, API bodies, DynamoDB keys, and domain types live in `@fog-mode/api-types` and are validated with Zod.
3. **Idempotency everywhere.** Every handler enforces conditional writes (`version > current` for TrainState, `stateHash` in Alert Ledger SK).
4. **Honest uncertainty.** Never fabricate live railway data. Always display active mode (`LIVE`, `REPLAY`, `SIMULATED`, or `SCHEDULE-ONLY`).
5. **No unmeasured claims.** Benchmark metrics must come directly from `npm run bench` with stated seeds and the simulator limitation caveat.
6. **Single-table DynamoDB.** Access-pattern-first design with GSIs (`GSI1` staleness sweep, `GSI2` active journeys by user) and TTL on personal/event data.
7. **RFC 7807 Problem Details** for all HTTP API errors.
8. **TypeScript strict mode** across every package, service, infra, and frontend workspace.

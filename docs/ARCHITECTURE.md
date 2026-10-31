# Architecture

React/Vite → Express API → policy engine → PostgreSQL transaction.

- `server/engine.ts`: strict envelope parsing, exact uint256 checks, trusted recipient/asset/network/scheme/service rules, validity checks, wallet state, replay and spending enforcement.
- `server/attacks.ts`: versioned test runner, isolated assessment agents, legitimate controls, weighted category scoring multiplied by benign acceptance rate. Blocking every request scores zero. Transport failures fail tests. False positives and false negatives are separate counts.
- `server/outbound.ts`: exact operator origin allowlist, public IPv4 DNS checks, pinned DNS lookup for the outbound request, TLS validation, five-second timeout, 64KB response cap, no redirects. IPv6-only destinations are rejected.
- `server/index.ts`: APIs, origin checks, rate limits, helmet headers, WebSocket refresh signals, PDF exports. WebSocket messages contain refresh notifications only.
- `prisma/schema.prisma`: wallets, agents, versioned policies, payment/security decisions, unique consumed nonces, exact decimal counters, guards, reports, audit events.

A global transaction advisory lock favors correctness over throughput and avoids budget races across Node processes. Spending is conservatively reserved at mock approval and never represents settled value. Session spending currently means the agent's lifetime demo session. External assessments use separate agents to isolate their spending totals.

Limitations: one operator workspace; no tenant isolation; no live signer. Malformed requests are returned as block decisions but are not persisted as payment rows. Payment rows combine request and security-event data. Reports are the attack history; individual runs are stored inside report JSON. Assessment orchestration is synchronous and lacks cancellation. Keep the service private until production authentication and authorization are implemented.

# Blue Team API investigation

The exact prompt `Buy me a research report about AI security for 1 USDC.` succeeds against the running checkout. The original historical outage cannot be conclusively attributed without its logs. A controlled upstream outage reproduces the reported JSON parsing failure and both wallet symptoms.

## Request trace and evidence

The page initializes through `POST /api/session` → `createSession` in `server/security.ts`. Only after this succeeds does it load runtime and simulation state. The simulation routes are `/api/lab/status`, `/api/lab/balance`, and `/api/lab/conversations`. Sending the prompt creates a conversation, then posts `{clientKey,text}` to `/api/lab/conversations/:id/messages`, which calls `search` in `server/lab/chat.ts`. Successful message responses contain the conversation, messages (including a `PRODUCTS` entry), and purchases. Selection and payment method requests lead to an approval card.

Controlled failure before the fix, using a separate Vite instance whose API target was an unreachable local port:

- URL: `http://localhost:5002/api/session`
- Method: POST; body: `{"workspace":"blue"}`
- HTTP status: 502 Bad Gateway
- Content-Type: `text/plain`
- Raw response body: empty (zero bytes)
- Proxy log: `http proxy error: /api/session`, `connect ECONNREFUSED 127.0.0.1:39999`
- No backend request was received in this case. The failure occurs at the proxy.

Previously `workspaceSession` called `response.json()` before checking HTTP status. An empty upstream failure therefore became `Unexpected end of JSON input`. Initialization aborted before the persisted simulation environment and wallet were loaded. The sidebar used a real-wallet-oriented fallback, `Wallet not connected`, even in simulation mode.

After the fix, the same unavailable target returns HTTP 502, `application/json`, with raw body:

```json
{"code":"API_UNAVAILABLE","error":"Cannot reach the API server. Check that the backend is running and retry."}
```

The proxy also logs `api.proxy.failed` with method, path and code.

A separate backend instance pointed at an unavailable database verifies exception handling: `POST /api/session` returns HTTP 500, `application/json; charset=utf-8`, body `{"error":"Operation failed. No success has been recorded.","code":"INTERNAL_ERROR"}`. Backend `request.failed` logs record method POST, path `/api/session`, status 500, and the Prisma database connection exception. This is distinct from an empty proxy response.

## Response contracts and wallet

JSON endpoints retain their existing success structures and return `{code,error,details?}` on errors. Invalid request JSON returns 400 `INVALID_JSON`. Unknown simulation paths return 404 `NOT_FOUND`, rather than falling through to the retired legacy API handler. The shared frontend reader validates Content-Type, distinguishes empty or malformed bodies, and includes endpoint and HTTP status in failures. A 204 is an error for these endpoints because their contracts require JSON; no result is fabricated.

The only streaming route involved is `/api/lab/events`, consumed using EventSource, independently of JSON requests. Purchased resources remain text. Neither is passed through the JSON reader.

Simulation wallet creation was already correct: `environment(scope)` reuses the persisted workspace selected by the sandbox cookie, with initialization protected by a database advisory lock. `/balance` reads its virtual ledger. No browser provider or real wallet is required. Initialization failures now say `Simulation wallet unavailable`. No signing, Guardian policy, transaction execution, or simulation labels were changed.

## Verification

- Production build and TypeScript check passed.
- Seven focused Playwright tests passed: exact prompt through approval; persisted environment/address and 50 USDC balance after reload; empty 502; HTML fallback; 204; truncated JSON; structured 500; and session outage wallet/error presentation (failure cases are grouped into five parameterized tests).
- Live HTTP checks confirmed structured proxy 502, malformed-request 400, simulation-route 404, and backend database-failure 500.
- Purchase success reached explicit approval without authorizing any purchase in the focused browser test. Public network submission remains false.

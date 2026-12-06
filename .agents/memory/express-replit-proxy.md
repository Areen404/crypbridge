---
name: Express behind Replit previews
description: Express trust-proxy configuration for rate limiting behind a Replit preview proxy.
---

When an Express API sits behind the local preview proxy, requests can carry `X-Forwarded-For`. `express-rate-limit` rejects that header when Express uses its default `trust proxy: false`.

**Why:** the forwarded header caused API requests to fail during preview use.

**How to apply:** configure the smallest verified proxy hop count before rate-limit middleware. Do not set `trust proxy` to `true` broadly.

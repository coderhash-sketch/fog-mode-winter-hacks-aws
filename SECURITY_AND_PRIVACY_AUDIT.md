# FOG MODE — Security & Privacy Audit

## Controls Verified by Automated Tests
- **Multi-User Isolation:** `GET /journeys/:id` returns `403 Forbidden` for cross-user access (`tests/pipeline.test.ts`).
- **7-Role Enterprise RBAC:** `passenger` blocked (`403`) on `/enterprise/overview`, `/incidents`, `/enterprise/audit/export`, `/crm/leads`, `/demo-requests` (`tests/enterprise-commercial.test.ts`).
- **Read-Only Enforcement:** `executive_readonly` can view overview & export CSV audit, blocked (`403`) on incident mutation.
- **Cross-Tenant Isolation:** `station-pryj` (`tenant-ir-ncr`) blocked (`403`) mutating Northern Railway's `INC-2026-0101` (`tenant-ir-nr`).
- **Path-Traversal Guard:** `GET /docs/file?name=../../package.json` returns `404` (allow-list regex `^[A-Z0-9_-]+\.md$`).
- **Spam & Duplicate Guard:** Honeypot rejection (`400`), consent enforcement (`400`), duplicate demo request rejection (`409 Conflict`).
- **Privacy Minimization:** Zero Aadhaar/payment/exact home GPS required; travel duration to station accepts user-entered minutes.
- **Remaining Production Hardening:** Replace local `X-Demo-User` auth header with verified Cognito JWTs behind API Gateway, add WAF & rate limiting, and switch CDK `RemovalPolicy` to `RETAIN`.

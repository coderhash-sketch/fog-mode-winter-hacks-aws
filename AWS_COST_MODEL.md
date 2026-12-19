# Fog Mode — AWS Cost Model (Illustrative)

Estimates produced by the interactive Workload Calculator in `web/src/views/PartnerView.tsx` are **illustrative only** — NOT official AWS price quotes.

- **Key cost levers:** Total monthly event volume (`trains × updates/day × 30 + journeys × events/journey × 30`), notification volume (especially SMS if enabled), DynamoDB/S3 retention days, and division count.
- **CDK Guardrail:** `infra/lib/fog-mode-stack.ts` includes a `$15/mo` AWS Budget alarm for sandbox/demo deployments.
- **Exclusions:** Carrier SMS fees, licensed railway data API fees, WAF/ECS Fargate when added, and AWS Support plans.

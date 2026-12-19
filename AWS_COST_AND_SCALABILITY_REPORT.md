# FOG MODE — AWS Cost & Scalability Report

- **Scale-to-Zero Baseline:** EventBridge, SQS, Lambda, DynamoDB on-demand, and SNS incur near-zero idle cost between disruption peaks.
- **Burst Scaling:** Dense winter fog events generate correlated event spikes absorbed smoothly by SQS queues before Lambda workers execute idempotent conditional writes.
- **Illustrative Monthly Sizing:** Use the interactive **Workload Calculator** in `Partner → AWS Partner` (`PartnerView.tsx`). Outputs are explicitly labeled **illustrative estimates, NOT official AWS price quotes**; SMS carrier charges and licensed railway data fees are excluded.
- **Dev Cost Guardrail:** `$15/mo` AWS Budget alarm defined in `infra/lib/fog-mode-stack.ts`.

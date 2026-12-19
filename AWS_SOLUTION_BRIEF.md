# Fog Mode — AWS Solution Brief

**Workload Profile:** Bursty, high-fan-out transit telemetry (calm baseline → dense fog spikes).  
**Core Flow:** `RailwayDataProvider → Validation/Normalization → Amazon EventBridge → Amazon SQS (+DLQ) → AWS Lambda → Amazon DynamoDB (Single-Table + WatchIndex) → Risk Engine → Alert Policy → Amazon SNS`.  
**Differentiator:** Zero AWS imports in `packages/core`, monotonic version conditional writes, `stateHash` alert deduplication, honest stale-data degradation, and 7-role RBAC across passenger, operations, and partner consoles.

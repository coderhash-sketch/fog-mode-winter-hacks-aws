# ADR-005: EventBridge + SQS vs Kinesis / MSK at MVP

- **Status:** Accepted
- **Context:** Demo and early commuter volumes emit tens to hundreds of events per minute, not national firehoses.
- **Decision:** Use **EventBridge + SQS (with DLQ) + Lambda + DynamoDB on-demand** at MVP. Deliberately exclude **Kinesis, MSK, Aurora, ECS, and OpenSearch**.
- **Scale-up path:** At national feed volume (>10k events/sec), introduce Kinesis Data Streams or MSK ahead of the Ingest Lambda while keeping Evaluate/Policy fan-out unchanged.

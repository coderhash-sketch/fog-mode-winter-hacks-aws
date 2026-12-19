# Fog Mode — AWS Sales Brief

- **Who buys:** Railway divisions, transit operators, CRIS/IRCTC digital teams, and regional rail operators with licensed feeds.
- **Problems solved:** Patchy delay updates, variable platform transfers, missed-connection anxiety, alert spam, and lack of auditable passenger communication.
- **Why AWS:** EventBridge/SQS/Lambda/DynamoDB handle seasonal fog spikes with zero idle compute and predictable single-digit-ms lookups.
- **Evidence:** 45+ automated tests, verified synthetic benchmarks (`Brier 0.1272`, `ROC AUC 0.9319`), clean CDK IaC.
- **Next step:** Bounded single-division pilot + APN Software Path / WAFR review.

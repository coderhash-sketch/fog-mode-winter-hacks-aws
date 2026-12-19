# FOG MODE — Real AWS Deployment & Evidence Report

**Report Date:** 2026-12-20  
**Target Stack Name:** `FogModeWinterHacksStack`  
**Target Region:** `ap-south-1` (Mumbai)  
**Deployment Status:** **BLOCKED — AWS CLI Not Installed & No Authenticated AWS Account**  
**AWS Account Identity:** *Unavailable (`aws` CLI not found; `~/.aws/credentials`, `~/.aws/config`, `AWS_PROFILE`, `AWS_ACCESS_KEY_ID` are all absent)*  
**Live Deployment Timestamp:** *None — zero AWS resources were created or modified.*

---

## 1. Exact Pre-Deployment Check Output (Section 2)

| Check | Result |
|---|---|
| `aws --version` | **Not installed** (`CommandNotFoundException`; `C:\Program Files\Amazon\AWSCLIV2\aws.exe` = `False`) |
| `npx cdk --version` | **`2.1151.0 (build a163dc3)`** |
| `aws configure list` | Blocked (`aws` CLI missing; `~/.aws/credentials` = `False`, `~/.aws/config` = `False`) |
| `aws sts get-caller-identity` | Blocked (no AWS CLI / no credentials) |
| Env vars (`AWS_PROFILE`, `AWS_ACCESS_KEY_ID`) | Both **`False`** |
| `AWS_REGION` / `CDK_DEFAULT_REGION` | Unset (stack defaults to **`ap-south-1`**) |

> **Honesty Commitment:** Zero AWS resource ARNs, CloudWatch logs, or email delivery receipts are fabricated here. Deployment stopped strictly at the authentication gate as instructed.

---

## 2. Everything Completed & Verified Locally (Ready for 1-Command Deploy)

- **Stack Name & Governance Tags (`infra/bin/fog-mode.ts`):** `FogModeWinterHacksStack` tagged with `Project=FogMode`, `Environment=Hackathon` (or `Production` when `-c deployEnv=prod`), `Owner=FogModeTeam`, `ManagedBy=AWS-CDK`.
- **CDK Synthesis (`cdk synth -c region=ap-south-1 --output cdk.out.hackathon`):** **Exit `0`**, confirmed `ap-south-1` assets, all 4 governance tags, **6 explicit `AWS::Logs::LogGroup` resources**, **0 inline `ZipFile` stubs**, non-wildcard CORS, and scoped `"cloudwatch:namespace": "FogMode"` IAM policies.
- **6 Real Bundled Lambda Functions (`esbuild` / `NodejsFunction`):**
  1. `IngestNormaliseFn` (`788.6kb`) — emits `events_received`, `events_processed`, `ingest_malformed_events`, `ingest_duplicate_events`, `heartbeat_gap_sec`.
  2. `EvaluateRiskFn` (`808.8kb`) — SQS batch consumer (`batchItemFailures`), emits `prediction_recalculations`, `events_failed`.
  3. `AlertPolicyFn` (`794.9kb`) — conditional `AlertLedger` Put + SNS `PublishCommand` (`deliveryConfirmed: false`), emits `alerts_generated`, `sns_publish_failures`.
  4. `RecoveryPlannerFn` (`804.4kb`) — persists ranked recovery options to DynamoDB.
  5. `StalenessSweeperFn` (`786.5kb`) — EventBridge Scheduler (`rate(2 minutes)`), queries `GSI1-StaleBucket`, emits `heartbeat_gap_sec`.
  6. `JourneyApiFn` (`919.6kb`) — HTTP API Gateway v2 + Cognito JWT claims + single-table `EnterpriseStore`.
- **Automated Tests (`npm test`):** **`9 / 9` test files, `64 / 64` tests PASSED** *(including mocked AWS SDK v3 adapter tests, strict `RUNTIME_MODE=AWS` fail-fast validation, SQS partial batch failure, SNS failure & honest `deliveryConfirmed: false`, and full 6-Lambda pipeline)*.
- **Typechecks:** `@fog-mode/shared`, `@fog-mode/service-journey-api`, `@fog-mode/infra` all exited **`0`**.

---

## 3. Expected Resources & Cost Exposure (Pre-Approval Summary)

For a low-volume hackathon demonstration in `ap-south-1`:
- **EventBridge Custom Bus + 3 Rules:** near `$0.00/mo` (free tier covers millions of dev events / ~$1 per million).
- **SQS Queue + DLQ (KMS encrypted):** `$0.00/mo` (first 1M requests free).
- **6 Lambda Functions (Node.js 22, 256–512 MB):** `$0.00/mo` (1M requests & 400k GB-sec free).
- **DynamoDB Single-Table (`PAY_PER_REQUEST`, PITR, 2 GSIs):** `< $0.50/mo` at demo scale.
- **KMS Customer-Managed Key (`FogModeDataKey`):** **`$1.00/mo`** fixed key fee (+ small request fee).
- **SNS Topic + 1 Email Subscription:** `$0.00/mo` (first 1,000 emails free).
- **API Gateway HTTP API, Cognito, CloudWatch (2 alarms, 1 dashboard, 6 log groups):** **`$0.00 – $3.00/mo`** (budget alarm set to `$15/mo` when `-c opsAlertEmail=...` is passed).
- **Estimated Total Hackathon Demo Exposure:** **`~$1.50 – $5.00 / month`** *(illustrative estimate; delete stack after demo via `cdk destroy` to stop ongoing charges)*.

---

## 4. Exact Steps for You to Unblock & Deploy

**Never paste AWS access keys or secret keys into chat.** Run these steps locally in PowerShell:

```powershell
# 1. Install AWS CLI v2 (Windows)
winget install --id Amazon.AWSCLI -e

# 2. Authenticate (preferred: IAM Identity Center / SSO)
aws configure sso
# OR standard profile:
# aws configure

# 3. Verify identity & region
aws sts get-caller-identity
aws configure get region   # confirm ap-south-1

# 4. Bootstrap CDK once in ap-south-1
cd "C:\Users\Anshika garg\.gemini\antigravity\scratch\fog-mode\infra"
npx cdk bootstrap aws://<YOUR_ACCOUNT_ID>/ap-south-1

# 5. Review diff (no changes applied yet)
npx cdk diff -c region=ap-south-1 -c opsAlertEmail=<YOUR_REAL_EMAIL> -c corsAllowedOrigins=http://localhost:5173

# 6. Deploy (creates billable resources)
npx cdk deploy -c region=ap-south-1 -c opsAlertEmail=<YOUR_REAL_EMAIL> -c corsAllowedOrigins=http://localhost:5173
```

7. **Confirm SNS Email Subscription:** Open the confirmation email from AWS Notifications sent to `<YOUR_REAL_EMAIL>` and click **Confirm subscription**.
8. **Notify me once authenticated & deployed** (or once step 3 succeeds), and I will execute the live end-to-end Delhi → Prayagraj → Kanpur AWS acceptance test (`EventBridge → SQS → Lambda → DynamoDB → SNS → CloudWatch`) and record real ARNs, logs, and delivery evidence.

---

## 5. Cleanup & Cost Control
```powershell
cd "C:\Users\Anshika garg\.gemini\antigravity\scratch\fog-mode\infra"
npx cdk destroy -c region=ap-south-1
```
*(In `dev` / `Hackathon` mode, resources use `RemovalPolicy.DESTROY` so cleanup removes the KMS key, table, queues, bucket, and log groups. Production `-c deployEnv=prod` enforces `RemovalPolicy.RETAIN` and `deletionProtection: true`.)*

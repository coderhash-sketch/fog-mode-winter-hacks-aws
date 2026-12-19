# Fog Mode — AWS Deployment Guide

1. Install AWS CLI v2 (`winget install --id Amazon.AWSCLI -e`) and authenticate locally via `aws configure sso` or `aws configure` (never share secrets in chat).
2. Verify identity: `aws sts get-caller-identity`.
3. Bootstrap once in Mumbai: `cd infra; npx cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1`.
4. Synthesize & inspect: `npx cdk synth -c region=ap-south-1`.
5. Deploy Hackathon stack: `npx cdk deploy -c region=ap-south-1 -c opsAlertEmail=<YOUR_EMAIL> -c corsAllowedOrigins=http://localhost:5173`.
6. Deploy Production stack (`RETAIN`, `deletionProtection: true`, 30d logs): pass `-c deployEnv=prod -c corsAllowedOrigins=https://your-domain.com`.
7. Confirm the SNS email subscription link sent to `<YOUR_EMAIL>`.
8. Cleanup (dev only): `npx cdk destroy -c region=ap-south-1`.

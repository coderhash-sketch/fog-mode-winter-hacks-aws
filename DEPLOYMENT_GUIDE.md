# Fog Mode — Deployment Guide

## Local Development
1. `npm install --legacy-peer-deps`
2. `npm run dev:api` (starts REST API on `http://localhost:4000`)
3. `npm run dev:web` (starts Vite UI on `http://localhost:5173`)
4. `npm test` (runs Vitest unit, scenario, catalogue & E2E suites)

## AWS Cloud Deployment (CDK — requires AWS credentials)
1. Configure target account & region (`ap-south-1` recommended for India residency).
2. `cd infra; npx cdk bootstrap; npx cdk synth`
3. Review `$15/mo` budget alert & KMS/Cognito/API GW outputs before `npx cdk deploy`.
4. Bind authorized railway data connector secrets in AWS Secrets Manager (never in code).

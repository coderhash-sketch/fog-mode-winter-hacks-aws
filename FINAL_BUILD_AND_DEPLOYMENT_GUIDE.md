# FOG MODE — Final Build & Deployment Guide

## Prerequisites
- Node.js 20+ (verified on `v24.13.0`), npm 10+ (Windows PowerShell 5.1 compatible)

## Local Run
```powershell
npm install --legacy-peer-deps
npm run dev:api   # http://localhost:4000 (REST API + RBAC + runtime emulation)
npm run dev:web   # http://localhost:5173 (Light enterprise default + Dark mode + Dark 3D)
```

## Verification Commands
```powershell
npm test                                    # Runs all 8 Vitest suites (56 tests)
npm run typecheck --workspace=@fog-mode/service-journey-api
npm run build --workspace=@fog-mode/web     # tsc --noEmit && vite build
npm run bench                               # Regenerates docs/17-benchmarks/*
```

## AWS CDK Production Deployment (Requires AWS Credentials)
1. Configure target account & region (`ap-south-1` recommended for India residency).
2. Switch `RemovalPolicy.DESTROY` → `RemovalPolicy.RETAIN` for DynamoDB, KMS & S3 in `infra/lib/fog-mode-stack.ts`.
3. `cd infra; npx cdk bootstrap; npx cdk synth; npx cdk deploy`.
4. Add authorized railway API keys via **AWS Secrets Manager** and enable **AWS WAF** on the HTTP API edge.

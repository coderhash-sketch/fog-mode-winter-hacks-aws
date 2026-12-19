# Fog Mode — Multi-Tenant Design

- **Passenger Isolation:** `PK = USER#<userId>` enforces strict per-user read/write boundaries (`403 Forbidden` on cross-user access, tested in `tests/pipeline.test.ts`).
- **Enterprise Tenant Isolation:** Incidents & enterprise resources carry `tenantId` (e.g., `tenant-ir-nr`, `tenant-ir-ncr`). Non-`platform_admin` mutations against another tenant return `403 Tenant Isolation Violation`.
- **Deployment Options:** Shared SaaS (logical PK isolation), Dedicated Tenant (per-customer table/stack), Customer-Controlled Cloud (deployed via CDK in customer's AWS account).

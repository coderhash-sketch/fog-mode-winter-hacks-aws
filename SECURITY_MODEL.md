# Fog Mode — Security Model & RBAC Matrix

| Role | Passenger Journeys | Enterprise Ops | Mutate Incidents | Audit Export | Founder CRM & Demos |
|---|---|---|---|---|---|
| `passenger` | Own only | ❌ 403 | ❌ 403 | ❌ 403 | ❌ 403 |
| `executive_readonly` | Own / view | ✅ Read | ❌ 403 | ✅ | ❌ 403 |
| `analyst` | Own / view | ✅ Read | ❌ 403 | ✅ | ❌ 403 |
| `station_operator` | Own / view | ✅ Tenant | ✅ Tenant | ✅ | ❌ 403 |
| `division_admin` | Own / view | ✅ Tenant | ✅ Tenant | ✅ | ❌ 403 |
| `railway_org_admin` | Own / view | ✅ Tenant | ✅ Tenant | ✅ | ❌ 403 |
| `platform_admin` | All | ✅ All | ✅ All | ✅ | ✅ |

*Local dev uses header/JWT emulation (`X-Demo-User`); production uses Amazon Cognito JWT authorizer defined in `infra/`.*

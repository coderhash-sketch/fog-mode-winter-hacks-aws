# Fog Mode — Railway Security Requirements

- **Data Residency:** Supports AWS `ap-south-1` (Mumbai) deployment or customer-controlled VPC/cloud account.
- **Minimal PII:** No Aadhaar, payment details, or unnecessary home GPS required. Travel time to station can be user-entered minutes.
- **Access Control:** 7 enterprise roles enforced server-side with strict tenant isolation (`tenantId`).
- **Auditability:** All operator actions & alert-policy decisions logged with actor, role, timestamp, and provenance.
- **Compliance Alignment:** Designed to align with India DPDP Act consent principles & CERT-In logging practices prior to production launch.

# FOG MODE — Final Implementation Gap Register

## Closed in Final Pass
1. **Duplicate Demo Request Handling** — Added `409 Conflict` RFC 7807 check on `(workEmail, organization, track)` in `services/journey-api/src/app.ts` + tested in `tests/master-compliance.test.ts`.
2. **Dedicated Hackathon Judge Mode** — Created `web/src/views/JudgeModeView.tsx` with 8-step pitch deck + 8 reproducible live-engine scenarios including live **Conflicting Multi-Source Updates** reconciliation trigger.
3. **Tailwind Dark Mode Defect** — Added `darkMode: 'class'` to `web/tailwind.config.js` + dropdown `<option>` contrast + single-line header polish.
4. **Master Compliance Pass 1 & 2 Tests** — Added `tests/master-compliance.test.ts` covering duplicate demo `409`, journey validation errors, 404 RFC 7807, DLQ poison event, duplicate `eventId`, out-of-order `version`, feed outage degradation, and concurrent update bursts.

## Remaining External / Low-Priority Gaps
| ID | Gap | Severity | Exact Unblock Requirement |
|---|---|---|---|
| G-01 | No live Indian Railways NTES API | **Blocked (External)** | Authorized CRIS/NTES or licensed API credentials |
| G-02 | AWS CDK stack not deployed to live account | **Blocked (External)** | Target AWS account, credentials, `cdk bootstrap && cdk deploy` |
| G-03 | External SNS email/SMS & demo email dispatch | **Blocked (External)** | Cloud deploy + verified SNS/SES/SMS carrier setup |
| G-04 | Real-world historical ground truth (Track 2 validation) | **Blocked (External)** | Controlled baseline-vs-pilot dataset |
| G-05 | `IndiaTopology3D` auto-bind to persisted active journey | **Low (Polish)** | Bind overview tab sliders optionally to `GET /journeys` |
| G-06 | `PreDepartureView` top-right quick-select dropdown sync | **Low (Polish)** | All 68 trains already selectable via `DelhiCatalogueExplorer` below |

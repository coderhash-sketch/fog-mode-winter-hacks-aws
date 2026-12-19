# Known Limitations & Honest Disclosure

1. **No Live Indian Railways API:** CRIS/NTES has no verified official public developer API. All Indian Railways telemetry in the demo is explicitly labeled `SIMULATED`.
2. **No Real-World Ground-Truth Validation Yet:** Benchmark metrics (`Brier`, `ECE`, `AUC`, `PR AUC`, `Precision`, `Recall`) are measured against a synthetic generative simulator with published seeds (`npm run bench`). **Simulator results do not prove real-world railway accuracy.**
3. **AWS Cloud Deployment Pending Credentials:** `infra/lib/fog-mode-stack.ts` is complete synthesizable TypeScript CDK IaC, while the interactive demo executes locally against the faithful single-table in-memory runtime (`localhost:4000`).
4. **Station Geometry Illustrative:** 3D station platform layouts (`RDG`, `NDLS`, `PRYJ`, `CNB`) are illustrative digital twins inspired by reference photos, not CAD-verified station surveys. Lift/escalator availability is explicitly shown as `"Availability unverified"` when no live feed reports it.
5. **Browser Push vs SMS:** Browser Web Push uses the real Web Notification API + Service Worker (`/sw.js`). Production SMS requires an authorized SMS provider (AWS Pinpoint / End User Messaging / Twilio) and budget approval.

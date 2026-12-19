# FOG MODE — Implementation Roadmap

| Stage | Objective | Key Deliverables | Status |
|---|---|---|---|
| **1. Audit** | Inspect full codebase & trace frontend→backend | `IMPLEMENTATION_AUDIT.md`, `GAP_REGISTER.md`, `BUILD_STATUS.md` | ✅ Complete |
| **2. Architecture** | Target data contracts, design tokens, ADRs | Updated `@fog-mode/api-types`, `ARCHITECTURE.md`, `SYSTEM_DESIGN.md` | 🔄 In Progress |
| **3. Core Intelligence** | Dijkstra pathfinding, Journey Validation, 5-tier risk (`Safe/Watch/Tight/AtRisk/LikelyMiss`) | `pathfinding.ts`, `validation.ts`, `survival.ts`, `recovery.ts` | ⏳ Next |
| **4. Data Providers** | Modular `RailwayDataProvider` + Indian Railways source research | `packages/adapters/src/providers.ts`, `DATA_SOURCE_RESEARCH.md` | ⏳ Pending |
| **5. Real Notifications** | Web Notification API + Service Worker + Notification Center | `web/public/sw.js`, `web/src/lib/notifications.ts`, `NotificationCenter.tsx` | ⏳ Pending |
| **6. Theme System** | WCAG AA Light + Dark mode, persistent toggle, permanent dark 3D | `ThemeContext.tsx`, semantic CSS tokens, theme-aware charts | ⏳ Pending |
| **7. Passenger UX** | Intelligent Journey Builder + Passenger/Command Center dual mode | `JourneyBuilderModal.tsx`, `JourneysView.tsx`, `App.tsx` | ⏳ Pending |
| **8. AWS & Benchmarks** | Honest AWS integration status, cost estimator, PR AUC/Precision/Recall | `TelemetryView.tsx`, `benchmark.ts`, `BenchmarksView.tsx` | ⏳ Pending |
| **9. Testing & Docs** | S1–S15 automated test suite + full 24-doc package | `tests/scenarios-s1-s15.test.ts`, root & `docs/` deliverables | ⏳ Pending |
| **10. Verification** | Full `typecheck`, `npm test`, `npm run bench`, `vite build`, live browser verification | Zero errors, updated `BUILD_STATUS.md` | ⏳ Pending |

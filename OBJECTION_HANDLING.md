# Fog Mode — Objection Handling Reference

Key buyer objections and honest responses (also interactive in `web/src/views/RailwaysView.tsx`):
1. **"We already have NTES."** → Fog Mode consumes read-only feeds; it adds personalized connection survival, transfer math & recovery ranking.
2. **"Where does data come from?"** → Reference 68-train catalogue + simulated live today; authorized API required for production; zero scraping.
3. **"How accurate is it?"** → Synthetic calibration verified (`Brier 0.1272`); real-world accuracy established only via controlled pilot.
4. **"What if feeds fail?"** → Honest degradation to `STALE · SCHEDULE-ONLY / Unknown`.
5. **"Why trust a startup?"** → Inspect the open tests, honest limitations, and start with a bounded 50:50 RailTech pilot.

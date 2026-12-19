# Fog Mode — Railway Data Requirements

Required read-only fields per train update (`TrainStateEvent`):
- Train number / service ID & service date (UTC)
- Station code & stop sequence
- Scheduled, estimated, and actual arrival/departure timestamps (UTC)
- Platform assignment (when officially verified)
- Operational status (`on_time`, `delayed`, `cancelled`, `terminated`, `diverted`, `held`)
- Source ID, `sourceTs` (distinct from `ingestedAt`), version number
- Optional: verified incoming-rake linkage ID, lift/escalator availability status

**Strict rule:** Missing fields are marked `UNAVAILABLE` / `"Availability unverified"` — never imputed as on-time or available.

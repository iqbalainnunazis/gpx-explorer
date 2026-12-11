# Basic Performance Profile — GPX Explorer

This file documents the JSON contract used by the Personal Performance and Race Planner features.

## Workflow

1. Workout TCX files and Huawei Health screenshots are analyzed outside GPX Explorer.
2. The analysis is summarized into one JSON file following this schema.
3. Import the JSON in **Personal performance**.
4. GPX Explorer stores only this compact profile locally. It does not store TCX files, screenshots, raw GPS points, or sensor samples.
5. When a GPX route is selected, Race Planner matches its uphill, flat, and downhill terrain segments to the profile.

## Required top-level properties

- `schema`: must be `gpx-explorer-performance-profile`.
- `schemaVersion`: must be integer `1`.
- `generatedAt`: ISO 8601 date-time.
- `period`: `startDate`, `endDate`, optional `activityCount`.
- `summary`: `activityCount`, `distanceKm`, `movingHours`, `elevationGainM`, `elevationLossM`; optional average/maximum HR and longest activity fields.

## Performance fields

- `flat.paceSecPerKm`: observed flat/rolling pace in seconds per kilometre.
- `climbingBands`: uphill grade bands. Each band can contain `minGradePct`, `maxGradePct`, `vamMPerHour`, `paceSecPerKm`, `avgHeartRateBpm`, `sampleDistanceKm`, and `sampleCount`.
- `downhillBands`: downhill grade bands. The band grade values are absolute grade percentages; pace is seconds per kilometre.
- `fatigueFactors`: optional pace multipliers applied after a given accumulated moving time. Example: `{ "afterHours": 3, "paceMultiplier": 1.12 }` means use a 12% slower pace after three moving hours.
- `prediction.uncertaintyPct`: uncertainty applied around the base moving-time prediction, from 0 to 60.
- `confidence.level`: `low`, `medium`, or `high`. Confidence notes should explain limited samples, missing sensors, or noisy elevation.

## Important modelling rules

- Pace fields are in seconds/km. VAM is in vertical metres/hour. Heart rate is bpm.
- Grade bands use positive absolute grade limits. For example, a 3–8% uphill band has `minGradePct: 3` and `maxGradePct: 8`.
- Race Planner only models a route segment when a matching performance band exists. Unsupported distance is shown as uncovered; no pace is invented for missing bands.
- Uphill time prefers VAM when present, otherwise uphill pace. Downhill time uses downhill pace. Flat time uses `flat.paceSecPerKm`.
- Fatigue multipliers apply by cumulative estimated moving time. Stop time is entered separately in the planner.
- Prediction ranges are estimates, not guarantees. Confidence and data coverage should remain visible.
- Avoid claiming grade-specific performance when samples are too small. Use null or omit missing metrics, and explain limitations in `confidence.notes`.

## Reference schema

See [performance-profile.schema.json](./performance-profile.schema.json) for machine-readable validation.

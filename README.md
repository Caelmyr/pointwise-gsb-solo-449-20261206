# Saddle Traverse

Serve this directory with `python3 -m http.server 8000` and open `http://localhost:8000/`. Run the capability tests with `node --test` from the same directory (no install or build step).

## The six-station Saddle card and the three engineering stations

The colleague's card is `Saddle survey`: six corners at `(0,0),(1,0),(2,0),(0,1),(1,1),(2,1)` with north-row (y=0) elevations `9,4,5` and south-row (y=1) elevations `0,8,3`. Both cells are triangulated from the north-west corner to the south-east corner (`(0,0)→(1,1)` and `(1,0)→(2,1)`). `Reverse survey` has the same six stations but only the west cell is re-diagonalled to `(1,0)→(0,1)`; `Missing south-west` has a transparent missing corner; `Zero survey` is a true-zero card.

A small test order is one complete three-point route with fixed endpoints `(0,.5)` and `(2,.5)` and exactly one crossing of the common edge `x=1` at one engineering station:

- P1 north `(1,.15)` — length `√449/10 ≈ 2.118962`, peak grade `223/√449 ≈ 10.524021` (fails the `8.5` cap), minimum `49/13 ≈ 3.769231` at `(16/13, 3/13)`;
- P2 mid `(1,.50)` — length `2.000000`, peak grade `8.000000`, minimum `3.500000` at `(1.5,.5)` (the shortest legal line);
- P3 south `(1,.85)` — length `√449/10 ≈ 2.118962` (equal to the north detour), peak grade `128/√449 ≈ 6.040693`, minimum `91/27 ≈ 3.370370` at `(44/27,17/27)` (the slope-margin line).

Under the default limits (minimum elevation `3`, peak absolute grade `8.5`) P2 and P3 are legal; P1 is stopped only by its peak grade. The comparison table recomputes all three from the real cut faces for the currently selected card and for any temporary limits you type.

## Signing flow

1. Compare the three complete routes in the **三条完整路线精确比较** panel (real length, peak grade, minimum elevation with board position and section distance, floor/grade margins, face evidence, verdict).
2. Use **按考虑开案① 少走一点** (picks the shortest legal route) or **② 给坡度留余量** (picks the legal route with the smallest peak grade), or click **选用并开案** on any row. Opening a case really places the fixed start and the chosen engineering station on the ordinary map; the endpoint is left for you to click at `(2,.5)` (map clicks snap to `0.05`) or to add with the coordinate fields.
3. Save the workbench with **Save survey** and reopen it with **Open saved survey**; the signed selection and the two placed marks survive, and you can still click the endpoint.
4. **签收并归档 · 交单** is enabled only when the walked three points exactly equal the signed route, every segment has a supporting triangle, and the current (possibly temporary) limits pass. Changing the floor/peak inputs live-updates both the comparison and the sign gate; the endpoint and engineering-station rules never change.
5. Signed cases are stored in the browser casebook (`localStorage`) with the independent original `40×20` terrain PNG and the same order's actual profile CSV, plus the signed selection, limits and measured metrics. The **已签案卷** table can retrieve a case (restoring map, profile and selection), download its separate PNG/CSV, export/import the whole archive, or delete a record. Starting a new case never removes earlier signed cases.

## Recipient originals and where they differ

The **Survey originals** panel accepts the recipient's original `40×20` terrain PNG and the original per-segment CSV separately:

- PNG is decoded and compared pixel-by-pixel against the case card; mismatches are counted, attributed to the west/east cell, listed at their first coordinates with expected/received RGBA, and painted red on a 40×20 diff canvas. A wrong-diagonal card with identical six stations (e.g. Reverse) differs in the whole west cell (400 of 800 pixels).
- CSV is parsed and compared row/field against the signed route's canonical profile; differences list the row, column name, expected and received values. The two equal-length detours (`y=.15` vs `y=.85`) produce different rows/grades, so a wrong-route CSV is caught even with the correct map.
- The two checks are independent and combined by conjunction: either file missing keeps the verdict **待补**; a wrong-diagonal PNG cannot be covered by a correct CSV and vice versa; a route crossing an unsupported face reports an evidence gap and stays pending.
- True-zero grades, a surveyed corner at elevation `0` (opaque dark pixel `[16,39,25,255]`), and transparent missing data (alpha `0`) are kept as distinct states.

The original workbench remains available without signing: choose any survey, draw free marks by clicks or coordinates, flip either diagonal, inspect the cut profile and segment table, and download terrain PNG / profile CSV / survey JSON.

## Modules

- `src/terrain.mjs` — six stations, fixtures, triangle construction (NW→SE or flipped west diagonal), barycentric weights and interpolation.
- `src/traverse.mjs` — cuts each leg at every crossed face interval and emits exact per-face segments with grades.
- `src/assessment.mjs` — measured summary and the floor/peak limits (with Chinese outcome labels).
- `src/routes.mjs` — the fixed endpoints and three engineering stations, exact three-route evaluation, minimum-location lookup, comparison and consideration picks.
- `src/differ.mjs` — pixel diffs, CSV row/field diffs and the combined independent verification verdict.
- `src/records.mjs` — `40×20` terrain raster, canonical profile CSV and the baseline exact comparators.
- `src/casebook.mjs` — localStorage signed-case ledger with import/export merging.
- `src/order.mjs` — opening an order, the sign readiness gate, immutable case records and restoring a draft from a case.
- `src/journal.mjs` — session draft, marks, diagonal toggles and version-1 save/reopen (carries the order selection).
- `src/map.mjs` — board/SVG transforms and profile scales.
- `src/app.mjs` — UI assembly, browser file handling, downloads and the case workflow.

Tests: `test/saddle.test.mjs` covers the baseline math and records/journal behavior; `test/order.test.mjs` covers the exact route judgments, custom limits, diffs, verification conjunction, the signing gate and the case ledger.

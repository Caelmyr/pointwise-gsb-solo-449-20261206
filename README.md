# Saddle Traverse

Serve this directory with `python3 -m http.server 8000` and open `http://localhost:8000/`. Run the capability tests with `node --test` from the same directory. No install or build step is required.

Choose a survey, mark a route using map clicks or the coordinate fields, and look at the individual profile segments. The grade is the change in elevation divided by the horizontal distance for that segment. The map snaps to 0.05 units. The coordinate fields also accept other positions within the board. Flip either diagonal to use a different triangulation of the same measured corners. Save a survey before adding more marks, then reopen it when the section can continue.

`src/terrain.mjs` builds the triangles and interpolates surveyed elevations. `src/traverse.mjs` cuts each route leg into exact face intervals. `src/assessment.mjs` defines the measured summary and limits. `src/records.mjs` encodes and compares the independent terrain and section originals. `src/journal.mjs` manages the survey session and its saved representation. `src/map.mjs` maps actual positions to the graphical section. `src/app.mjs` assembles the controls and browser file handling.

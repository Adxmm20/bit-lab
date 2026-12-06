# Screenshots

The main [README](../../README.md) references three images from this folder. They are captured from the live app in the light Lab Bench theme.

| Filename | What it shows |
|---|---|
| `level-map.png` | The level map: chapter headings, level tiles, stars on solved levels, and the locked bonus chapter. |
| `mid-build-failing-row.png` | Level 6 (Half Adder) mid-build. The XOR is wired to both outputs, so the Sum column is right and the Carry column is wrong. The live truth table shows `1/4 cases` and names the failure per row — `✕ C: got 1, expected 0` — with no Run button, because the table is live. |
| `solved-four-bit-adder.png` | Level 8 solved: four Full Adder chips carry-chained, each labelled `A B Cin` / `S Cout`, `256/256 cases`, three stars, `4 chips · par 4`, and the floating-carry note visible under the board. |

All three were captured after the Run button was removed and the truth table became live, so they match the shipped product. If the UI changes again, re-capture rather than leaving these stale:

1. Open the app, set the browser to the light colour scheme, and unlock levels by solving them or by seeding `localStorage['bit-lab-progress']`.
2. Capture the three screens as above.
3. Save as PNG with these exact filenames.

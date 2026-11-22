# fast-anything scan report (2026-11-22)

Generated: `2026-11-22T22:25:32.922Z`
Candidate: `table-renderers` (Width-aware table renderer tests; pure computation.)
Exit code: 0
Duration: 282 ms
Capture: complete (65536 byte cap)

## Command

```
fast-anything scan -- node scripts/table.test.mjs
```

## Output

```
⚡ fast-anything v0.7.0
▸ profiling node scripts/table.test.mjs
✓ node scripts/table.test.mjs ran in 70ms

   #  function                        time                  calls  verdict
   1  scripts.lib.table.fitTable      ▏           1.9%          -  · too small to matter
   2  scripts.lib.table.layoutText    ▏           1.8%          -  · too small to matter
   3  scripts.lib.table.wrapBlock                 0.4%          -  · too small to matter
   4  scripts.lib.table.frame                     0.4%          -  · too small to matter
   5  scripts.lib.table.columnGeome…  ▏           0.9%          -  ↳ ported inside fitTable
   6  scripts.lib.table.wrapWords     ▏           0.9%          -  ↳ ported inside layoutText

  Nothing portable takes a real share of the run yet. The ✗ reasons above say what's in the way.
```

## Standard error

```
None.
```

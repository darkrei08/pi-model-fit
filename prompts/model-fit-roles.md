---
description: Show the model-fit role matrix (route, effort, context, output floor, allowance)
---
Work in the pi-model-fit skill root: `/root/git/personale/pi.dev/pi-model-fit` (the directory holding `SKILL.md` and `scripts/`).

Run these two commands, in this order, and print each table verbatim:

```
node scripts/inventory.mjs --table
node scripts/quota.mjs --table
```

Rules:
- Do not re-run research, do not edit any file, do not change aliases, roles or credentials.
- After the tables, add at most three lines: one per row that shows `NO` (route not listed by Pi), `FAIL` (output floor below 32K for a code role), or `single-account chokepoint`. Say which role and which command or login would resolve it. If no row has a flag, say so in one line.
- Never state a token quota for a domain whose plan reports `UNKNOWN`.

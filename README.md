# pi-model-fit

Agent skill that, when new models ship or prices change, recommends the best model and effort per Pi workflow role and alias for your subscription plan, using the live pi.dev catalog and web evidence.

- `scripts/plan.mjs` detects your OpenAI and Anthropic plans from Pi's local login (prints plan names only).
- `scripts/catalog.mjs` lists models and prices from pi.dev and flags new ones (`--update` records a baseline).
- `references/rubric.md` maps roles to requirements.

Install: clone, then link into `~/.agents/skills/pi-model-fit`. Needs Node 22+.

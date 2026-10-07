# pi-model-fit

Agent skill that, when new models ship or prices change, recommends the best model and effort per Pi workflow role and alias for your subscription plan, using the live pi.dev catalog and web evidence.

- `scripts/plan.mjs` detects your OpenAI and Anthropic plans from Pi's local login (prints plan names only).
- `scripts/catalog.mjs` lists models, prices and accepted thinking levels from pi.dev (openai-codex, anthropic, google, opencode-go) and flags new ones (`--update` records a baseline).
- `scripts/drift.mjs <models.json>` compares a local Pi `models.json` with pi.dev and exits 1 on price, context or level drift.
- `references/claude-code.md` summarizes how Claude Code selects the model and effort.
- `references/rubric.md` maps roles to requirements.

## Install

Install with the Vercel Skills CLI (Node 22+; the repository is private, so `git` must be authenticated for GitHub):

```bash
# Pi (global), same mechanism as Engineering Excellence
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit --global --agent pi --copy --yes

# Every supported agent
npx skills@latest add darkrei08/pi-model-fit --skill pi-model-fit \
  --agent codex claude-code antigravity antigravity-cli pi --global
```

From a local checkout, replace `darkrei08/pi-model-fit` with `.`. The scripts need no dependencies:

```bash
node scripts/inventory.mjs   # installed and logged-in providers, usable models, alias/role resolution
node scripts/plan.mjs        # OpenAI and Anthropic plan
node scripts/catalog.mjs     # pi.dev catalog; add --update to record a baseline
node scripts/drift.mjs ~/.pi/agent/models.json   # local models.json vs pi.dev
```

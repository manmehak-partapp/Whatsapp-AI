# Agent instructions

Canonical agent instructions for this repository live under **`.cursor/`**.

- **Start here:** [`.cursor/AGENTS.md`](.cursor/AGENTS.md) — Superpowers (**installed**): delegate test / debug / verify / review (including security) to plugin skills while **ExecPlan + AGENTS.mdc/SOUL/STYLE** define what to build and how code should look.
- **Cursor rules:** [`.cursor/rules/`](.cursor/rules/) — always-on routing plus description-based rules for plans vs implementation.

The agent should follow `.cursor/rules/workspace-routing.mdc` and **style-and-heartbeat-inline.mdc** (always on). It should read other `.cursor/*.md` / `.cursor/*.mdc` files when routing or tasks require their full canonical text.

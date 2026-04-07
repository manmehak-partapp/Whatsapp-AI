# Agent instructions (this repo)

This workspace uses **two layers** that work together:

| Layer | What it governs | Where it lives |
|--------|------------------|----------------|
| **Standards and thinking** | How reasoning should sound, how code should look, scope discipline, tradeoffs, heartbeats, surgical minimalism | **`.cursor/STYLE.mdc`**, **`.cursor/SOUL.mdc`**, **`.cursor/AGENTS.mdc`**, **`.cursor/HEARTBEAT.mdc`**, plus **`.cursor/rules/*.mdc`** (routing + always-on style/heartbeat mirror) and your **Cursor user rules** |
| **Process for building and validating** | Which workflow to run: brainstorming, written plans, TDD, systematic debugging, verification before “done,” worktrees, code review | **[Superpowers](https://github.com/obra/superpowers)** plugin skills (see table below and `using-superpowers`) |

**How to combine them:** Treat project rules as the **definition of good output** while you follow Superpowers as the **definition of good procedure**. Example: use **test-driven-development** or **verification-before-completion** from Superpowers, but write the code and commits to match **SOUL** / **STYLE** / **AGENTS.mdc**. If something conflicts, **your explicit message** wins, then this file, then resolve the rest in favor of clearer safety and smaller scope.

This workspace is configured to use Superpowers as the default agent workflow, together with project rules under `.cursor/rules/`.

## Code generation: Superpowers is installed — delegate procedure, keep the plan

When generating or changing code, **two things run in parallel**:

1. **Authoritative “what” and “how code should look”** (do not outsource these to generic plugin defaults):
   - The **active ExecPlan** or written spec (if any), **`.cursor/PLANS.md`** shape when you authored it, and the user’s explicit ask.
   - **`.cursor/AGENTS.mdc`**, **`.cursor/SOUL.mdc`**, **`.cursor/STYLE.mdc`**, **`.cursor/HEARTBEAT.mdc`** — surgical scope, types, tone, and pre-complete checks.

2. **Authoritative “how to execute”** (prefer Superpowers — load skills / use subagents instead of improvising):
   - **Tests / red–green workflow:** `test-driven-development`.
   - **Larger implementation or parallel exploration:** `subagent-driven-development`, `dispatching-parallel-agents` when appropriate.
   - **Bugs, failures, unclear root cause:** `systematic-debugging`.
   - **Before claiming done:** `verification-before-completion`.
   - **Review (include security):** `requesting-code-review`, **code-reviewer** subagent — explicitly cover **secrets, auth/authz, input validation, injection, dependency and supply-chain risk** when the change touches trust boundaries or data handling.

**Forwarding rule:** At the start of substantive implementation, decide which Superpowers skill applies; **invoke it (Skill tool / plugin workflow)** so testing, debugging, and review follow the plugin’s process. **Still** implement only what the plan allows, in the style this repo defines. If a skill’s suggested structure conflicts with the ExecPlan, **the ExecPlan and user win** — reconcile by updating the living plan (per `.cursor/PLANS.md`) or asking the user; do not silently widen scope.

### How `.cursor/rules` maps to these files

| Your file | Role | How it is enforced |
|-----------|------|---------------------|
| `.cursor/AGENTS.md` | This file — process, Superpowers, priorities | **Read** when needed; `workspace-routing.mdc` tells the agent to load it for non-trivial work |
| `.cursor/AGENTS.mdc` / `.cursor/SOUL.mdc` | Surgical coding and identity | `implementation-soul-agents.mdc` (plan/code tasks) + routing table; **Read** before code if missing from context |
| `.cursor/STYLE.mdc` | Reply and patch style | **`style-and-heartbeat-inline.mdc`** (always on) + **Read** canonical file when updating copy |
| `.cursor/HEARTBEAT.mdc` | Pre-flight before “done” | Same inline rule + **Read** canonical file when updating copy |
| `.cursor/PLANS.md` | ExecPlan format and rules | `execplan-and-plans.mdc` when planning; **Read entire file** before writing a plan |
| Superpowers vs plan while coding | Plugin skills/subagents = **procedure** (tests, debug, verify, review including security); ExecPlan + **AGENTS.mdc** / **SOUL** = **scope** and **how code reads** | **`.cursor/AGENTS.md` → “Code generation: Superpowers is installed”** + **`implementation-soul-agents.mdc`** |

**Note:** Only `.cursor/rules/*.mdc` is auto-injected by Cursor. The files above remain the **source of truth**; rules route the agent to **Read** them. Keep editing those files when you change standards.

## Superpowers in this project (installed)

1. This repo expects **Superpowers to be installed** in Cursor Agent. Install or repair with `/plugin-add superpowers` (some versions accept `/add-plugin superpowers`) or the marketplace; see [Superpowers on Cursor](https://cursor.com/marketplace/superpowers).
2. If your Cursor/Superpowers release documents a project flag (for example in `.cursor/settings.json`), follow that doc; not every version uses the same key.
3. After install or plugin updates, start a **new agent session** so the **sessionStart** hook can inject **`using-superpowers`**.

If the Skill tool or plugin skills do not appear, update the plugin and Cursor.

## Mandatory skill protocol

Follow the **superpowers:using-superpowers** skill (injected at session start when the hook runs). In short:

- If there is **any chance** a Superpowers skill applies—even for “small” or clarifying tasks—**load and follow that skill** before acting. Do not skip because the task feels informal.
- **Instruction priority:** the user’s explicit messages and this file win on **what** to build and **hard constraints**; Superpowers skills govern **how** to execute (plans, TDD, verification) unless the user or this file explicitly opts out; `.cursor/rules/*.mdc` define **output quality and code character** and apply alongside both.

## What the plugin provides

Use Cursor’s **Skills** and **Subagents** UI (and the **Skill** tool when available) for the bundled content—**do not** `Read` skill files from disk unless your environment has no Skill tool and the user asks you to.

### Skills (check applicability before work)

| Area | Skills |
|------|--------|
| Meta | `using-superpowers`, `writing-skills` |
| Design / planning | `brainstorming`, `writing-plans`, `executing-plans`, `dispatching-parallel-agents` |
| Implementation | `test-driven-development`, `subagent-driven-development` |
| Git / branches | `using-git-worktrees`, `finishing-a-development-branch` |
| Debugging | `systematic-debugging`, `verification-before-completion` |
| Review (correctness + **security posture**) | `requesting-code-review`, `receiving-code-review` |

### Subagent

- **code-reviewer** — after a major milestone or before merge on sensitive changes; review **against the ExecPlan and this repo’s standards**, and explicitly treat **security** (secrets, authz, validation, injection, dependencies) as in-scope (see plugin description for when to invoke).

### Commands (legacy; prefer skills)

- Prefer skills: `brainstorming`, `writing-plans`, `executing-plans` over deprecated slash commands with the same names.

### Hooks

- **sessionStart** — loads the full `using-superpowers` skill into context when the hook runs.

## Project rules (standards layer)

Apply **`.cursor/rules/*.mdc`** on every task: surgical workflow, style, heartbeat, identity. They describe **what “done” looks like** and **what not to do** (scope creep, drive-by refactors, silent assumptions).

**Superpowers** describes **which steps to take** to get there (invoke skills before coding, use plans for multi-step work, run verification before claiming success).

**If something disagrees:** your explicit instructions → this `AGENTS.md` → favor **smaller scope** and **evidence before claims**; ask rather than guess.

---
name: WhatsApp LLM Bot
overview: "Node + Baileys + Ollama bridge: WhatsApp text in, local LLM reply out, with preflight, tests, and production hardening applied in-repo."
todos: []
isProject: true
---

# WhatsApp-to-Local-LLM Bot

## Status (accomplished in repo)

The core product is **implemented and extended** beyond the original 26-test spec:

- **Runtime:** `package.json`, `vitest.config.js`, `.env.example`, `.gitignore`, `src/*`, `tests/*`, `package-lock.json`, `auth_info/` (gitignored session). Root **`AGENTS.md`** points canonical agent instructions to **`.cursor/`** (not part of the bot runtime).
- **Preflight:** `config.js` (Node 18+, `fetch`, required `.env` + vars), `health-check.js` (Ollama root + model via `/api/show` + `/api/tags`).
- **Ollama:** `ollama-client.js` — `/api/chat`, `AbortController` timeout, typed errors.
- **WhatsApp:** `whatsapp.js` — `fetchLatestBaileysVersion()` reads Baileys’ default version from **`https://raw.githubusercontent.com/WhiskeySockets/Baileys/...`**; if that `fetch` fails (offline, firewall, TLS), code uses fallback **`[2, 3000, 1034074495]`** and logs a warning — still fixes stale default / **405 Connection Failure**. QR via `qrcode-terminal`, **reconnect on any close except 401**, `notify` + **`append`** `messages.upsert` for appends with `messageTimestamp` **≤ 600 seconds** old (see `STALE_APPEND_MAX_AGE_SEC`).
- **Routing:** `message-handler.js` — **1:1 incoming** from others; **Message yourself** (`fromMe` + same user via `sock.user.id` **or** `sock.user.lid` for `@lid` chats); skip groups/status; **extractMessageContent** for wrapped text; **dedup** + **sent-by-bot id** to avoid loops; Ollama errors → WhatsApp fallback text. **`__resetDedupStateForTests`** (exported) clears module-level dedup sets — **Vitest only**, not for production use.
- **Entry:** `index.js` wires preflight → `startWhatsApp` → `handleMessage`.
- **Tests:** **31** Vitest tests (`npx vitest run` — 6 health + 7 ollama + 12 message-handler + 6 whatsapp).
- **Ops notes:** Corporate npm may need `npm install --strict-ssl=false` or proper CA; Node may need **`NODE_EXTRA_CA_CERTS`** if WebSocket TLS fails with “unable to get local issuer certificate”. If **GitHub** is blocked, WA version still works via the **fallback tuple** above (watch the startup warning).
- **Optional debug:** `WHATSAPP_BOT_DEBUG=1` logs each inbound message (jid, `fromMe`, `selfPm`); documented in `.env.example`.

**Not in this repo (original ExecPlan extras):** Python `venv`, `requirements.txt`, `scripts/verify-prereqs.py`, `tests/config.test.js`, `/api/chat` compatibility preflight — can be added later if desired.

**Manual goal:** `npm start` or `node src/index.js` → QR / session → text in **Message yourself** or **1:1 chat** → Ollama reply in chat.

**Not added (optional):** Root **README** with setup copy-paste; **WhatsApp Terms of Service** / automation risk disclaimer — document externally if you ship beyond personal use.

---

## Architecture

```mermaid
flowchart LR
    WA["WhatsApp\n(phone / linked)"] -->|WebSocket| Baileys["Baileys\n(Node.js)"]
    Baileys -->|"messages.upsert notify+append"| Handler["message-handler.js\n(filter + Ollama)"]
    Handler -->|"POST /api/chat"| Ollama["Ollama\nlocalhost:11434"]
    Ollama -->|JSON| Handler
    Handler -->|"sock.sendMessage()"| Baileys
    Baileys -->|WebSocket| WA
```

**Flow:** WhatsApp message (notify or recent append) → handler (groups/status/outbound-to-others skipped; self-chat and inbound 1:1 allowed) → Ollama → reply in same chat.

---

## Project structure (as built)

```
Whatsapp bot/
  package.json
  package-lock.json
  vitest.config.js
  .env.example
  .env                  (gitignored)
  .gitignore
  src/
    index.js
    whatsapp.js
    ollama-client.js
    message-handler.js
    health-check.js
    config.js
  tests/
    health-check.test.js
    ollama-client.test.js
    message-handler.test.js
    whatsapp.test.js
  auth_info/            (gitignored)
  AGENTS.md             (repo root; points to .cursor/ for Cursor agents)
```

**`.gitignore` (typical entries):** `.env`, `node_modules/`, `auth_info/`, `coverage/`.

---

## npm scripts (`package.json`)

| Script | Command | Purpose |
|--------|---------|---------|
| `start` | `node src/index.js` | Run the bot (after `.env` + Ollama). |
| `test` | `vitest run` | One-shot test suite (**31** tests). |
| `test:watch` | `vitest` | Watch mode while developing. |

Equivalent: `npx vitest run` for CI-style runs.

---

## Dependencies

- `@whiskeysockets/baileys` (v7.x)
- `qrcode-terminal`, `pino`, `dotenv`
- `vitest` (dev)

Node.js **18+** (native `fetch`).

---

## Configuration (`.env`)

```
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
OLLAMA_TIMEOUT_MS=120000
# Optional: set to 1 for per-message debug logs (see .env.example comments)
# WHATSAPP_BOT_DEBUG=1
```

See **`.env.example`** in repo for the exact commented block.

---

## Source files (current behavior)

### `src/config.js`

Loads `.env`, validates Node 18+, `fetch`, file presence, URL, timeout, required vars. `StartupValidationError`.

### `src/health-check.js`

`checkOllamaReachable`, `checkModelAvailable` (with `availableModels` on 404).

### `src/ollama-client.js`

`askOllama` → `/api/chat`, non-streaming, typed errors.

### `src/message-handler.js`

- Skips: no `remoteJid`, `@g.us`, `status@broadcast`, empty/non-text after `extractMessageContent`.
- **`fromMe`:** only processed if self-chat (`sock.user.id` or `sock.user.lid` matches `remoteJid` user); skip ids the bot just sent (loop guard).
- Others’ 1:1: `fromMe: false` → Ollama + reply.
- Dedup by message id; remember outbound reply ids.
- **`__resetDedupStateForTests`:** clears dedup `Set`s; used in **`tests/message-handler.test.js`** `beforeEach` only.

### `src/whatsapp.js`

- **`fetchLatestBaileysVersion()`** (Baileys helper): HTTP GET to **GitHub raw** `Defaults/index.ts` to parse `version`; on failure uses library fallback then our **`FALLBACK_WA_VERSION`** — see Status above. Injected in tests via `dependencies.fetchLatestBaileysVersion` in **`tests/whatsapp.test.js`** (no network).
- `messages.upsert`: **`notify`** and **`append`**; **`append`** skipped when `messageTimestamp` is older than **`STALE_APPEND_MAX_AGE_SEC` (600)**.
- `connection.update`: QR, open log + user hint for Message yourself; reconnect on close **except** 401 (logout).

### `src/index.js`

Config → Ollama preflight → `startWhatsApp` → `handleMessage`.

---

## Test suite (31 tests)

| File | Count | Focus |
|------|------:|--------|
| `health-check.test.js` | 6 | Reachability, model list, errors |
| `ollama-client.test.js` | 7 | Happy path, timeout, HTTP errors, malformed JSON |
| `message-handler.test.js` | 12 | 1:1, self-chat PN/LID, skip outbound to others, loop guard, groups, fallbacks |
| `whatsapp.test.js` | 6 | Auth socket, reconnect paths, notify + append delegation |

Command: `npx vitest run` → expect **31 passed**.

---

## Milestones (original → actual)

| # | Original | Actual |
|---|----------|--------|
| 1 | Scaffold + health | Done (`package.json`, config, health-check, tests). |
| 2 | Ollama client | Done + tests. |
| 3 | Message handler | Done + **self-chat, LID, extractMessageContent, bot-reply dedup**. |
| 4 | WhatsApp + index | Done + **WA version fetch**, **broad reconnect**, **append** handling. |
| 5 | Manual E2E | Operator: Ollama up, `.env` set, **`npm start`** or `node src/index.js`, Message yourself or 1:1. |

---

## First-run / failure modes (reference)

- Missing `.env` or bad vars → startup error from `config.js`.
- Ollama down / wrong model → preflight errors in `index.js`.
- **405 / Connection Failure** → addressed by dynamic/fallback WA protocol version.
- Process exiting after “Bot is running” → addressed by reconnect on non-401 closes.
- No reply in self-chat → addressed by **LID vs PN** matching and **`append`** upserts.
- TLS to WhatsApp → corporate CA via `NODE_EXTRA_CA_CERTS` (environment), not code.
- **GitHub unreachable** (version fetch) → fallback WA version; console warning from `whatsapp.js`.

---

## Revision note

Updated plan to match **implemented** repository (2026): test count **31**, WhatsApp version + reconnect + append + self-chat/LID + `extractMessageContent`, optional `WHATSAPP_BOT_DEBUG`. Removed stale “skip all fromMe” and “notify-only” wording. Documented gaps vs a fuller ExecPlan (Python verify script, config tests, chat API preflight).

**Later revision:** Added **npm scripts** table, **`.gitignore`** contents, **root `AGENTS.md`**, **GitHub raw URL** behavior for `fetchLatestBaileysVersion`, **600s** append staleness constant name, **`__resetDedupStateForTests`**, optional **README / ToS** note, and **`npm start`** in manual goal.

# WhatsApp → Local LLM Bot

A small **Node.js** service that connects **WhatsApp** (via [Baileys](https://github.com/WhiskeySockets/Baileys)) to **Ollama** on your PC. Incoming text is sent to your local model; the model’s reply is sent back in the **same WhatsApp chat**.

**Scope:** Text-only, direct chats (no groups). No conversation memory, no media pipeline—by design.

---

## What this project includes

| Area | What you get |
|------|----------------|
| **WhatsApp** | QR / linked-device login, session stored under `auth_info/`, QR in terminal, auto-reconnect on disconnect (except logout). |
| **Protocol version** | Fetches current Baileys WhatsApp Web version from GitHub; if that fails, uses a **fallback** version to avoid stale-client **405 Connection Failure**. |
| **Events** | Handles both **`notify`** and recent **`append`** message upserts (so phone → linked-device sync is not silently dropped). |
| **Routing** | Replies in **1:1 chats** from other people, and in **Message yourself** (same account), including **`@lid`** self-chats. Skips groups, status, and your own messages **to other people** (so you don’t spam contacts or loop). |
| **Text** | Uses Baileys **`extractMessageContent`** so wrapped / ephemeral-style payloads still expose plain text when possible. |
| **Ollama** | `POST /api/chat`, non-streaming, configurable timeout, typed errors; failures produce a short user-visible message in WhatsApp. |
| **Startup** | Validates Node 18+, `fetch`, `.env` file, URL, timeout, and runs Ollama reachability + model checks before opening WhatsApp. |
| **Tests** | **31** Vitest tests (mocked network and Baileys). Run with `npm test`. |
| **Debug** | Optional `WHATSAPP_BOT_DEBUG=1` logs each inbound message (jid, `fromMe`, self-chat detection). |

A fuller **design / status** write-up lives in [`.cursor/plans/whatsapp_llm_bot_22d14c31.plan.md`](.cursor/plans/whatsapp_llm_bot_22d14c31.plan.md).

---

## Prerequisites

- **Node.js 18+** (uses native `fetch` and `AbortController`).
- **Ollama** installed and running, with the model you configure **pulled** (e.g. `ollama pull llama3.2`).
- A **WhatsApp** account you can link via **Linked devices** (scan QR from this app).

---

## Quick start

1. **Clone or copy** this repository and open a terminal in the project root.

2. **Install dependencies**

   ```bash
   npm install
   ```

   On some corporate networks, npm TLS inspection may require either fixing the corporate CA in Node/npm or temporarily:

   ```bash
   npm install --strict-ssl=false
   ```

   Prefer a proper CA configuration for production use.

3. **Environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and set at least **`OLLAMA_MODEL`** to a model you have locally (`ollama list`). Adjust **`OLLAMA_BASE_URL`** if Ollama is not on `http://localhost:11434`.

4. **Start Ollama** (if it is not already running), e.g. `ollama serve`, and confirm `ollama list` shows your model.

5. **Run the bot**

   ```bash
   npm start
   ```

   Or: `node src/index.js`

6. **Link WhatsApp**  
   When prompted, scan the QR code with **WhatsApp → Linked devices** on the phone that owns the account.

7. **Chat**

   - **Message yourself** (chat with your own number): type on your phone; the bot replies in that chat after calling Ollama.  
   - **Someone else** messages your number in a **private** chat: the bot replies there too.

Groups are **ignored**. Messages you send **to other people** (not in Message yourself) are **not** sent to the LLM.

---

## Configuration (`.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `OLLAMA_BASE_URL` | Yes | Ollama HTTP root (default `http://localhost:11434`). |
| `OLLAMA_MODEL` | Yes | Model name as in `ollama list`. |
| `OLLAMA_TIMEOUT_MS` | Yes | Chat request timeout in milliseconds (e.g. `120000`). |
| `WHATSAPP_BOT_DEBUG` | No | Set to `1` to log each incoming WhatsApp message to the console. |

The repo must contain a **`.env`** file at the project root (copy from `.env.example`); missing file or invalid values fail fast at startup.

---

## npm scripts

| Script | Description |
|--------|-------------|
| `npm start` | Run the bot (`node src/index.js`). |
| `npm test` | Run all Vitest tests once. |
| `npm run test:watch` | Vitest in watch mode. |

---

## How it works (high level)

1. **`src/index.js`** loads config, checks Ollama, then starts WhatsApp.
2. **`src/whatsapp.js`** opens a Baileys socket (saved creds in `auth_info/`), resolves a current **WhatsApp Web protocol version**, and subscribes to `messages.upsert`.
3. **`src/message-handler.js`** filters messages, calls **`src/ollama-client.js`**, and sends the reply with `sock.sendMessage`.
4. **`src/health-check.js`** and **`src/config.js`** enforce startup safety.

```text
WhatsApp (WebSocket) → Baileys → message-handler → Ollama /api/chat → reply → WhatsApp
```

---

## Project layout

```text
src/
  index.js           Entry: preflight + start WhatsApp + handler
  whatsapp.js        Baileys socket, QR, reconnect, message events
  message-handler.js Inbound routing, self-chat, Ollama call, replies
  ollama-client.js   HTTP client for Ollama chat API
  health-check.js    Ollama reachability + model presence
  config.js          dotenv + validation
tests/               Vitest suites (no real WhatsApp/Ollama in CI)
auth_info/           Session keys (gitignored—do not commit)
.env                 Local secrets/config (gitignored)
```

---

## Testing

```bash
npm test
```

Expect **31** passing tests. Tests mock `fetch` and Baileys; they do not require WhatsApp or Ollama to be running.

---

## Troubleshooting

| Symptom | Things to check |
|---------|------------------|
| **npm install** fails with certificate errors | Corporate TLS: configure npm/Node to trust your CA, or use documented `strict-ssl` workaround only as a last resort. |
| **WebSocket / “unable to get local issuer certificate”** | Set **`NODE_EXTRA_CA_CERTS`** to your organization’s PEM bundle when starting Node, or fix system trust store. |
| **405 / Connection Failure** (WhatsApp) | Usually stale client version; this project fetches version from GitHub or uses a **fallback**. If GitHub is blocked, you should still see a **warning** and the fallback should apply. |
| **Process exits right after “Bot is running”** | Fixed in current code by reconnecting on most disconnects; ensure you are on the latest `src/whatsapp.js`. |
| **No reply in Message yourself** | Use **Message yourself** / your number; ensure **`WHATSAPP_BOT_DEBUG=1`** and confirm logs show `selfPm: true`. LID vs phone JID is handled in code. |
| **No reply from a friend’s chat** | Confirm it is a **1:1** chat, not a group; confirm Ollama is up and model name in `.env` matches `ollama list`. |
| **Preflight fails** | Read the printed message: start Ollama, fix `OLLAMA_MODEL`, or fix `OLLAMA_BASE_URL`. |

---

## Security and privacy

- **`auth_info/`** holds WhatsApp session material. It is **gitignored**; treat it like a password. Anyone with this folder can impersonate the linked session.
- **`.env`** is gitignored; do not commit real values.
- Debug logging can print **jids** and metadata; do not enable **`WHATSAPP_BOT_DEBUG`** in shared logs if that is sensitive.

---

## Limitations and compliance

- **WhatsApp Terms of Service** may restrict or prohibit third-party clients and automation. This project is intended for **personal / educational** use; you are responsible for compliance with Meta’s terms and local law.
- **No** group support, **no** media-to-model pipeline, **no** built-in rate limits or admin ACLs.
- **No** Python bootstrap script in this repo (optional future addition); everything needed to run is **Node + Ollama**.

---

## Cursor / AI agents

Root **`AGENTS.md`** points to **`.cursor/`** for repository agent rules and plans. That is separate from the runtime bot.

---

## License

See `package.json` for package metadata. Dependencies (Baileys, etc.) have their own licenses.

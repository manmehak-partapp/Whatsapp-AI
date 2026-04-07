import fs from "node:fs/promises";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

export async function startWhatsApp(onMessage, config = {}, dependencies = {}) {
  const authDir = config.authDir ?? "./auth_info";
  const makeSocket = dependencies.makeWASocket ?? makeWASocket;
  const useAuthState = dependencies.useMultiFileAuthState ?? useMultiFileAuthState;
  const disconnectReasons = dependencies.DisconnectReason ?? DisconnectReason;
  const renderQr = dependencies.renderQr ?? ((qr) => qrcode.generate(qr, { small: true }));
  const restart =
    dependencies.restart ??
    ((handler, nextConfig, nextDependencies) =>
      startWhatsApp(handler, nextConfig, nextDependencies));
  const fetchVersion =
    dependencies.fetchLatestBaileysVersion ?? fetchLatestBaileysVersion;

  try {
    await fs.mkdir(authDir, { recursive: true });
  } catch (error) {
    throw new Error(
      `Cannot create auth directory '${authDir}'. Check folder permissions. ${error.message}`
    );
  }

  const { state, saveCreds } = await useAuthState(authDir);

  const fetched = await fetchVersion();
  const FALLBACK_WA_VERSION = [2, 3000, 1034074495];
  const waVersion =
    fetched.isLatest && Array.isArray(fetched.version) && fetched.version.length === 3
      ? fetched.version
      : FALLBACK_WA_VERSION;
  if (!fetched.isLatest && fetched.error) {
    console.warn(
      "Could not fetch latest WhatsApp Web protocol version (network or TLS). Using built-in fallback."
    );
  }

  const sock = makeSocket({
    auth: state,
    version: waVersion,
    logger: pino({ level: "silent" })
  });

  sock.ev.on("creds.update", saveCreds);

  const STALE_APPEND_MAX_AGE_SEC = 600;

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    const nowSec = Date.now() / 1000;
    for (const message of messages) {
      if (type === "append") {
        const ts = message.messageTimestamp;
        if (ts !== undefined && ts !== null) {
          if (nowSec - Number(ts) > STALE_APPEND_MAX_AGE_SEC) continue;
        }
      }
      await onMessage(sock, message);
    }
  });

  sock.ev.on("connection.update", (update) => {
    const { connection, qr, lastDisconnect } = update;
    if (qr) {
      renderQr(qr);
    }
    if (connection === "open") {
      console.log("WhatsApp connected.");
      console.log(
        "From your phone: open the chat with yourself (Message yourself / your number) and send a text — it will go to the local LLM."
      );
    }
    if (connection !== "close") {
      return;
    }

    const statusCode = lastDisconnect?.error?.output?.statusCode;
    if (statusCode === disconnectReasons.loggedOut) {
      console.error("WhatsApp session logged out. Re-scan QR to continue.");
      return;
    }

    // Baileys closes the socket for many reasons (428 closed, 408 lost, 515 restart, etc.).
    // Only 401 is a hard stop; everything else should start a new socket or the Node
    // process has no open handles and exits right after "Bot is running".
    const reason =
      lastDisconnect?.error?.message ?? `code ${statusCode ?? "unknown"}`;
    console.error(`WhatsApp disconnected (${reason}). Reconnecting...`);
    restart(onMessage, config, dependencies);
  });

  return sock;
}

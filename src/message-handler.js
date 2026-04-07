import {
  OllamaTimeoutError,
  OllamaUnreachableError,
  askOllama
} from "./ollama-client.js";
import {
  areJidsSameUser,
  extractMessageContent,
  jidNormalizedUser
} from "@whiskeysockets/baileys";

const handledMessageIds = new Set();
const handledMessageOrder = [];
const MAX_TRACKED_IDS = 500;

const sentByBotMessageIds = new Set();
const sentByBotMessageOrder = [];

function rememberMessageId(id) {
  handledMessageIds.add(id);
  handledMessageOrder.push(id);

  if (handledMessageOrder.length > MAX_TRACKED_IDS) {
    const oldest = handledMessageOrder.shift();
    handledMessageIds.delete(oldest);
  }
}

function rememberSentByBotMessageId(id) {
  sentByBotMessageIds.add(id);
  sentByBotMessageOrder.push(id);
  if (sentByBotMessageOrder.length > MAX_TRACKED_IDS) {
    const oldest = sentByBotMessageOrder.shift();
    sentByBotMessageIds.delete(oldest);
  }
}

/** Same JID as the logged-in account (WhatsApp "Message yourself" chat). */
function isSelfPm(sock, remoteJid) {
  const me = sock?.user;
  if (!me?.id || !remoteJid) return false;
  const r = jidNormalizedUser(remoteJid);
  if (areJidsSameUser(r, jidNormalizedUser(me.id))) return true;
  if (me.lid && areJidsSameUser(r, jidNormalizedUser(me.lid))) return true;
  return false;
}

function getText(message) {
  if (!message?.message) {
    return null;
  }

  const inner = extractMessageContent(message.message);
  if (!inner) return null;
  return (
    inner.conversation ??
    inner.extendedTextMessage?.text ??
    null
  );
}

function getFailureReply(error) {
  if (error instanceof OllamaTimeoutError) {
    return "Sorry, the local LLM timed out. Please try again.";
  }
  if (error instanceof OllamaUnreachableError) {
    return "Sorry, I could not reach the local LLM. Please check Ollama and try again.";
  }
  return "Sorry, the local LLM is unavailable right now. Please try again.";
}

export function __resetDedupStateForTests() {
  handledMessageIds.clear();
  handledMessageOrder.length = 0;
  sentByBotMessageIds.clear();
  sentByBotMessageOrder.length = 0;
}

export async function handleMessage(sock, message, config, dependencies = {}) {
  const ask = dependencies.askOllama ?? askOllama;
  const remoteJid = message?.key?.remoteJid;
  const messageId = message?.key?.id;
  const fromMe = Boolean(message?.key?.fromMe);

  if (!remoteJid) return;

  if (process.env.WHATSAPP_BOT_DEBUG === "1") {
    console.log("[whatsapp-bot] message", {
      remoteJid,
      fromMe,
      id: messageId,
      selfPm: isSelfPm(sock, remoteJid),
      hasPayload: Boolean(message?.message)
    });
  }
  if (remoteJid.endsWith("@g.us")) return;
  if (remoteJid === "status@broadcast") return;

  if (fromMe) {
    if (!isSelfPm(sock, remoteJid)) return;
    if (messageId && sentByBotMessageIds.has(messageId)) return;
  }

  if (messageId && handledMessageIds.has(messageId)) return;
  if (messageId) rememberMessageId(messageId);

  const text = getText(message);
  if (!text || !text.trim()) return;

  try {
    const responseText = await ask(text.trim(), config);
    const sent = await sock.sendMessage(remoteJid, { text: responseText });
    const sentId = sent?.key?.id;
    if (sentId) rememberSentByBotMessageId(sentId);
  } catch (error) {
    try {
      const sent = await sock.sendMessage(remoteJid, {
        text: getFailureReply(error)
      });
      const sentId = sent?.key?.id;
      if (sentId) rememberSentByBotMessageId(sentId);
    } catch (sendError) {
      console.error("Failed to send fallback WhatsApp reply:", sendError.message);
    }
  }
}

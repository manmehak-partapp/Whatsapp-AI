import { beforeEach, describe, expect, it, vi } from "vitest";
import { OllamaTimeoutError, OllamaUnreachableError } from "../src/ollama-client.js";
import {
  __resetDedupStateForTests,
  handleMessage
} from "../src/message-handler.js";

const config = {
  ollamaBaseUrl: "http://localhost:11434",
  ollamaModel: "llama3.2",
  ollamaTimeoutMs: 1000
};

function buildMessage(overrides = {}) {
  return {
    key: {
      fromMe: false,
      remoteJid: "123@s.whatsapp.net",
      id: "msg-1",
      ...overrides.key
    },
    message: {
      conversation: "hello",
      ...overrides.message
    }
  };
}

describe("handleMessage", () => {
  let sock;
  let askOllamaMock;

  beforeEach(() => {
    __resetDedupStateForTests();
    sock = {
      user: { id: "999@s.whatsapp.net" },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: "sent-by-bot" } })
    };
    askOllamaMock = vi.fn().mockResolvedValue("llm response");
  });

  it("replies to normal direct text messages", async () => {
    await handleMessage(sock, buildMessage(), config, { askOllama: askOllamaMock });

    expect(askOllamaMock).toHaveBeenCalledWith("hello", config);
    expect(sock.sendMessage).toHaveBeenCalledWith("123@s.whatsapp.net", {
      text: "llm response"
    });
  });

  it("skips fromMe messages in chats with other people (not Message yourself)", async () => {
    await handleMessage(
      sock,
      buildMessage({
        key: { fromMe: true, remoteJid: "123@s.whatsapp.net", id: "out-1" }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).not.toHaveBeenCalled();
  });

  it("processes fromMe text in Message-yourself chat (same account JID)", async () => {
    const selfSock = {
      user: { id: "123@s.whatsapp.net" },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: "bot-reply-1" } })
    };

    await handleMessage(
      selfSock,
      buildMessage({
        key: { fromMe: true, remoteJid: "123@s.whatsapp.net", id: "self-1" }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).toHaveBeenCalledWith("hello", config);
    expect(selfSock.sendMessage).toHaveBeenCalledWith("123@s.whatsapp.net", {
      text: "llm response"
    });
  });

  it("treats self-chat as LID remoteJid when sock.user.lid matches", async () => {
    const selfSock = {
      user: { id: "123@s.whatsapp.net", lid: "24123456789012@lid" },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: "bot-reply-lid" } })
    };

    await handleMessage(
      selfSock,
      buildMessage({
        key: {
          fromMe: true,
          remoteJid: "24123456789012@lid",
          id: "self-lid-1"
        }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).toHaveBeenCalledWith("hello", config);
  });

  it("does not call Ollama again for the bot's own reply in self-chat", async () => {
    const selfSock = {
      user: { id: "123@s.whatsapp.net" },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: "bot-reply-2" } })
    };

    await handleMessage(
      selfSock,
      buildMessage({
        key: { fromMe: true, remoteJid: "123@s.whatsapp.net", id: "self-2" }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).toHaveBeenCalledTimes(1);

    await handleMessage(
      selfSock,
      buildMessage({
        key: {
          fromMe: true,
          remoteJid: "123@s.whatsapp.net",
          id: "bot-reply-2"
        },
        message: { conversation: "llm response" }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).toHaveBeenCalledTimes(1);
  });

  it("skips group messages", async () => {
    await handleMessage(
      sock,
      buildMessage({ key: { remoteJid: "123@g.us" } }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).not.toHaveBeenCalled();
  });

  it("skips status broadcast messages", async () => {
    await handleMessage(
      sock,
      buildMessage({ key: { remoteJid: "status@broadcast" } }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).not.toHaveBeenCalled();
  });

  it("skips non-text messages", async () => {
    await handleMessage(
      sock,
      buildMessage({
        message: { conversation: undefined, imageMessage: { mimetype: "image/png" } }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).not.toHaveBeenCalled();
  });

  it("skips empty text messages", async () => {
    await handleMessage(
      sock,
      buildMessage({ message: { conversation: "   " } }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).not.toHaveBeenCalled();
  });

  it("uses extendedTextMessage when conversation is absent", async () => {
    await handleMessage(
      sock,
      buildMessage({
        message: { conversation: undefined, extendedTextMessage: { text: "hello ext" } },
        key: { id: "msg-2" }
      }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(askOllamaMock).toHaveBeenCalledWith("hello ext", config);
  });

  it("sends fallback message when Ollama is unreachable", async () => {
    askOllamaMock.mockRejectedValue(new OllamaUnreachableError());

    await handleMessage(
      sock,
      buildMessage({ key: { id: "msg-3" } }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(sock.sendMessage).toHaveBeenCalledWith("123@s.whatsapp.net", {
      text: "Sorry, I could not reach the local LLM. Please check Ollama and try again."
    });
  });

  it("sends timeout fallback message when Ollama times out", async () => {
    askOllamaMock.mockRejectedValue(new OllamaTimeoutError());

    await handleMessage(
      sock,
      buildMessage({ key: { id: "msg-4" } }),
      config,
      { askOllama: askOllamaMock }
    );

    expect(sock.sendMessage).toHaveBeenCalledWith("123@s.whatsapp.net", {
      text: "Sorry, the local LLM timed out. Please try again."
    });
  });
});

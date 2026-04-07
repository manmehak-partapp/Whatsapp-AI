import { describe, expect, it, vi } from "vitest";
import {
  OllamaMalformedResponseError,
  OllamaModelNotFoundError,
  OllamaServerError,
  OllamaTimeoutError,
  OllamaUnreachableError,
  askOllama
} from "../src/ollama-client.js";

const config = {
  ollamaBaseUrl: "http://localhost:11434",
  ollamaModel: "llama3.2",
  ollamaTimeoutMs: 20
};

describe("askOllama", () => {
  it("returns assistant text on valid response", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: { content: "hello back" } })
    });

    const result = await askOllama("hello", config, fetchMock);

    expect(result).toBe("hello back");
  });

  it("throws OllamaUnreachableError when fetch fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaUnreachableError
    );
  });

  it("throws OllamaTimeoutError when request aborts", async () => {
    const fetchMock = vi.fn().mockImplementation((_url, options) => {
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const abortError = new Error("aborted");
          abortError.name = "AbortError";
          reject(abortError);
        });
      });
    });

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaTimeoutError
    );
  });

  it("throws OllamaModelNotFoundError on 404", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaModelNotFoundError
    );
  });

  it("throws OllamaServerError on 500", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaServerError
    );
  });

  it("throws OllamaMalformedResponseError on invalid JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("invalid json");
      }
    });

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaMalformedResponseError
    );
  });

  it("throws OllamaMalformedResponseError on missing message content", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: {} })
    });

    await expect(askOllama("hello", config, fetchMock)).rejects.toBeInstanceOf(
      OllamaMalformedResponseError
    );
  });
});

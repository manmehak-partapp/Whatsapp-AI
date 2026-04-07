import { describe, expect, it, vi } from "vitest";
import { checkModelAvailable, checkOllamaReachable } from "../src/health-check.js";

describe("health-check", () => {
  it("returns ok when Ollama is reachable", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "Ollama is running"
    });

    const result = await checkOllamaReachable("http://localhost:11434", fetchMock);

    expect(result).toEqual({ ok: true });
  });

  it("returns error when Ollama is unreachable", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));

    const result = await checkOllamaReachable("http://localhost:11434", fetchMock);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("ECONNREFUSED");
  });

  it("returns error when Ollama root response is unexpected", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "unexpected body"
    });

    const result = await checkOllamaReachable("http://localhost:11434", fetchMock);

    expect(result).toEqual({ ok: false, error: "Unexpected Ollama root response." });
  });

  it("returns ok when model is available", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    const result = await checkModelAvailable("http://localhost:11434", "llama3.2", fetchMock);

    expect(result).toEqual({ ok: true });
  });

  it("returns available models when target model is missing", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ models: [{ name: "llama3.2" }, { name: "qwen2.5" }] })
      });

    const result = await checkModelAvailable("http://localhost:11434", "missing-model", fetchMock);

    expect(result.ok).toBe(false);
    expect(result.availableModels).toEqual(["llama3.2", "qwen2.5"]);
  });

  it("returns error when model check cannot reach Ollama", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));

    const result = await checkModelAvailable("http://localhost:11434", "llama3.2", fetchMock);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("network down");
  });
});

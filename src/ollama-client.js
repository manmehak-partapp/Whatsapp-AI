function joinUrl(baseUrl, endpoint) {
  return `${baseUrl.replace(/\/$/, "")}${endpoint}`;
}

export class OllamaUnreachableError extends Error {
  constructor(message = "Could not reach Ollama.") {
    super(message);
    this.name = "OllamaUnreachableError";
  }
}

export class OllamaTimeoutError extends Error {
  constructor(message = "Ollama request timed out.") {
    super(message);
    this.name = "OllamaTimeoutError";
  }
}

export class OllamaModelNotFoundError extends Error {
  constructor(message = "Ollama model was not found.") {
    super(message);
    this.name = "OllamaModelNotFoundError";
  }
}

export class OllamaServerError extends Error {
  constructor(message = "Ollama returned an error.") {
    super(message);
    this.name = "OllamaServerError";
  }
}

export class OllamaMalformedResponseError extends Error {
  constructor(message = "Ollama returned an invalid response payload.") {
    super(message);
    this.name = "OllamaMalformedResponseError";
  }
}

export async function askOllama(prompt, config, fetchImpl = fetch) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.ollamaTimeoutMs);

  try {
    let response;
    try {
      response = await fetchImpl(joinUrl(config.ollamaBaseUrl, "/api/chat"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: config.ollamaModel,
          messages: [{ role: "user", content: prompt }],
          stream: false
        }),
        signal: controller.signal
      });
    } catch (error) {
      if (error?.name === "AbortError") {
        throw new OllamaTimeoutError();
      }
      throw new OllamaUnreachableError(error?.message ?? "Could not reach Ollama.");
    }

    if (!response.ok) {
      if (response.status === 404) {
        throw new OllamaModelNotFoundError(
          `Model '${config.ollamaModel}' not found.`
        );
      }
      if (response.status >= 500) {
        throw new OllamaServerError(`Ollama server error: HTTP ${response.status}.`);
      }
      throw new OllamaServerError(`Ollama request failed: HTTP ${response.status}.`);
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new OllamaMalformedResponseError("Ollama response was not valid JSON.");
    }

    const content = payload?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new OllamaMalformedResponseError(
        "Ollama response did not include message.content."
      );
    }

    return content;
  } finally {
    clearTimeout(timeoutId);
  }
}

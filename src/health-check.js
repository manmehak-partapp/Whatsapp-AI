function joinUrl(baseUrl, endpoint) {
  return `${baseUrl.replace(/\/$/, "")}${endpoint}`;
}

export async function checkOllamaReachable(baseUrl, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(joinUrl(baseUrl, "/"), { method: "GET" });
    if (!response.ok) {
      return { ok: false, error: `Ollama returned HTTP ${response.status}.` };
    }

    const body = await response.text();
    if (!body.includes("Ollama is running")) {
      return { ok: false, error: "Unexpected Ollama root response." };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Ollama is unreachable: ${error.message}` };
  }
}

export async function checkModelAvailable(baseUrl, model, fetchImpl = fetch) {
  try {
    const showResponse = await fetchImpl(joinUrl(baseUrl, "/api/show"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: model })
    });

    if (showResponse.ok) {
      return { ok: true };
    }

    if (showResponse.status === 404) {
      let availableModels = [];
      try {
        const tagsResponse = await fetchImpl(joinUrl(baseUrl, "/api/tags"), {
          method: "GET"
        });
        if (tagsResponse.ok) {
          const payload = await tagsResponse.json();
          availableModels = Array.isArray(payload.models)
            ? payload.models.map((item) => item.name).filter(Boolean)
            : [];
        }
      } catch {
        availableModels = [];
      }

      return {
        ok: false,
        error: `Model '${model}' not found.`,
        availableModels
      };
    }

    return {
      ok: false,
      error: `Model lookup failed with HTTP ${showResponse.status}.`
    };
  } catch (error) {
    return {
      ok: false,
      error: `Model check failed because Ollama is unreachable: ${error.message}`
    };
  }
}

import { loadConfig, StartupValidationError } from "./config.js";
import { checkModelAvailable, checkOllamaReachable } from "./health-check.js";
import { handleMessage } from "./message-handler.js";
import { startWhatsApp } from "./whatsapp.js";

export async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof StartupValidationError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const reachability = await checkOllamaReachable(config.ollamaBaseUrl);
  if (!reachability.ok) {
    console.error(
      `${reachability.error} Start Ollama with: ollama serve`
    );
    process.exitCode = 1;
    return;
  }

  const modelCheck = await checkModelAvailable(
    config.ollamaBaseUrl,
    config.ollamaModel
  );
  if (!modelCheck.ok) {
    const available = (modelCheck.availableModels ?? []).join(", ");
    const availableText = available ? ` Available models: ${available}.` : "";
    console.error(
      `${modelCheck.error}${availableText} Pull with: ollama pull ${config.ollamaModel}`
    );
    process.exitCode = 1;
    return;
  }

  await startWhatsApp((sock, message) => handleMessage(sock, message, config));
  console.log("Bot is running");
}

main().catch((error) => {
  console.error("Fatal startup error:", error.message);
  process.exitCode = 1;
});

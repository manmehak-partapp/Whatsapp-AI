import fs from "node:fs";
import path from "node:path";
import { config as loadDotenv } from "dotenv";

export class StartupValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "StartupValidationError";
  }
}

function assertNodeVersion() {
  const major = Number(process.versions.node.split(".")[0]);
  if (!Number.isInteger(major) || major < 18) {
    throw new StartupValidationError(
      `Unsupported Node.js version ${process.version}. Use Node.js 18 or newer.`
    );
  }
}

function assertFetchAvailable() {
  if (typeof globalThis.fetch !== "function") {
    throw new StartupValidationError(
      "Global fetch is not available. Use Node.js 18 or newer."
    );
  }
}

function requireEnvFile(cwd = process.cwd()) {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) {
    throw new StartupValidationError(
      "Missing .env file. Copy .env.example to .env and set OLLAMA_MODEL."
    );
  }
}

function parseTimeout(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new StartupValidationError(
      "OLLAMA_TIMEOUT_MS must be a positive integer."
    );
  }
  return parsed;
}

function parseBaseUrl(value) {
  try {
    return new URL(value).toString().replace(/\/$/, "");
  } catch {
    throw new StartupValidationError("OLLAMA_BASE_URL must be a valid URL.");
  }
}

export function loadConfig(options = {}) {
  const envPath = options.envPath ?? path.join(process.cwd(), ".env");
  loadDotenv({ path: envPath });

  assertNodeVersion();
  assertFetchAvailable();
  requireEnvFile(path.dirname(envPath));

  const baseUrl = process.env.OLLAMA_BASE_URL;
  const model = process.env.OLLAMA_MODEL;
  const timeout = process.env.OLLAMA_TIMEOUT_MS;

  if (!baseUrl) {
    throw new StartupValidationError("OLLAMA_BASE_URL is required.");
  }
  if (!model || !model.trim()) {
    throw new StartupValidationError("OLLAMA_MODEL is required.");
  }
  if (!timeout) {
    throw new StartupValidationError("OLLAMA_TIMEOUT_MS is required.");
  }

  return {
    ollamaBaseUrl: parseBaseUrl(baseUrl),
    ollamaModel: model.trim(),
    ollamaTimeoutMs: parseTimeout(timeout)
  };
}

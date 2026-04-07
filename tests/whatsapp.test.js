import { describe, expect, it, vi } from "vitest";
import { startWhatsApp } from "../src/whatsapp.js";

function mockFetchLatestVersion() {
  return vi.fn().mockResolvedValue({
    version: [2, 3000, 999000001],
    isLatest: true
  });
}

function createEventBus() {
  const handlers = new Map();
  return {
    on(eventName, callback) {
      handlers.set(eventName, callback);
    },
    emit(eventName, payload) {
      const callback = handlers.get(eventName);
      if (callback) {
        callback(payload);
      }
    }
  };
}

describe("startWhatsApp", () => {
  it("creates socket with auth state", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const useAuthState = vi.fn().mockResolvedValue({
      state: { creds: { token: "x" } },
      saveCreds: vi.fn()
    });

    await startWhatsApp(vi.fn(), {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion()
    });

    expect(useAuthState).toHaveBeenCalledWith("./auth_info");
    expect(makeSocket).toHaveBeenCalled();
    expect(makeSocket.mock.calls[0][0].auth).toEqual({ creds: { token: "x" } });
    expect(makeSocket.mock.calls[0][0].version).toEqual([2, 3000, 999000001]);
  });

  it("reconnects on restartRequired close status", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const restart = vi.fn();
    const useAuthState = vi.fn().mockResolvedValue({
      state: {},
      saveCreds: vi.fn()
    });

    await startWhatsApp(vi.fn(), {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion(),
      DisconnectReason: { restartRequired: 515, loggedOut: 401 },
      restart
    });

    ev.emit("connection.update", {
      connection: "close",
      lastDisconnect: { error: { output: { statusCode: 515 } } }
    });

    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("reconnects on connectionClosed (not only restartRequired)", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const restart = vi.fn();
    const useAuthState = vi.fn().mockResolvedValue({
      state: {},
      saveCreds: vi.fn()
    });

    await startWhatsApp(vi.fn(), {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion(),
      DisconnectReason: { connectionClosed: 428, loggedOut: 401 },
      restart
    });

    ev.emit("connection.update", {
      connection: "close",
      lastDisconnect: { error: { output: { statusCode: 428 } } }
    });

    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("does not reconnect on logout status", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const restart = vi.fn();
    const useAuthState = vi.fn().mockResolvedValue({
      state: {},
      saveCreds: vi.fn()
    });

    await startWhatsApp(vi.fn(), {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion(),
      DisconnectReason: { restartRequired: 515, loggedOut: 401 },
      restart
    });

    ev.emit("connection.update", {
      connection: "close",
      lastDisconnect: { error: { output: { statusCode: 401 } } }
    });

    expect(restart).not.toHaveBeenCalled();
  });

  it("delegates append messages when recent (sync/offline path)", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const useAuthState = vi.fn().mockResolvedValue({
      state: {},
      saveCreds: vi.fn()
    });
    const onMessage = vi.fn();

    await startWhatsApp(onMessage, {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion()
    });

    const message = {
      key: { id: "m-append" },
      message: { conversation: "synced" },
      messageTimestamp: Math.floor(Date.now() / 1000)
    };
    ev.emit("messages.upsert", { type: "append", messages: [message] });

    const sock = makeSocket.mock.results[0].value;
    expect(onMessage).toHaveBeenCalledWith(sock, message);
  });

  it("delegates notify messages to onMessage callback", async () => {
    const ev = createEventBus();
    const makeSocket = vi.fn().mockReturnValue({ ev });
    const useAuthState = vi.fn().mockResolvedValue({
      state: {},
      saveCreds: vi.fn()
    });
    const onMessage = vi.fn();

    const sock = await startWhatsApp(onMessage, {}, {
      makeWASocket: makeSocket,
      useMultiFileAuthState: useAuthState,
      fetchLatestBaileysVersion: mockFetchLatestVersion()
    });

    const message = { key: { id: "m1" }, message: { conversation: "hello" } };
    ev.emit("messages.upsert", { type: "notify", messages: [message] });

    expect(onMessage).toHaveBeenCalledWith(sock, message);
  });
});

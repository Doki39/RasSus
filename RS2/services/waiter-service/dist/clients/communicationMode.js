"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearCommunicationModeCache = clearCommunicationModeCache;
exports.resolveCommunicationMode = resolveCommunicationMode;
let cache = null;
function clearCommunicationModeCache() {
    cache = null;
}
async function resolveCommunicationMode() {
    if (cache && Date.now() - cache.at < 2000) {
        return cache.mode;
    }
    const base = process.env.MANAGEMENT_HTTP_URL ?? "http://management-service:3001";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
        const odgovor = await fetch(`${base}/postavke/komunikacija`, {
            signal: controller.signal,
        });
        if (!odgovor.ok) {
            throw new Error("status");
        }
        const tijelo = (await odgovor.json());
        const mode = tijelo.mode === "async" ? "async" : "sync";
        cache = { mode, at: Date.now() };
        return mode;
    }
    catch {
        const fallback = (process.env.COMMUNICATION_MODE ?? "sync").toLowerCase();
        return fallback === "async" ? "async" : "sync";
    }
    finally {
        clearTimeout(timeout);
    }
}

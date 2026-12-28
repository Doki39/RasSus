"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.predajKuhinjiSync = predajKuhinjiSync;
exports.zabiljeziManagementSync = zabiljeziManagementSync;
async function predajKuhinjiSync(payload) {
    const base = process.env.KITCHEN_HTTP_URL ?? "http://kitchen-service:3003";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const odgovor = await fetch(`${base}/internal/tickets`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal,
        });
        if (!odgovor.ok) {
            return { ok: false, poruka: `Kuhinja HTTP ${odgovor.status}` };
        }
        return { ok: true, poruka: "Predano kuhinji (sync)." };
    }
    catch {
        return { ok: false, poruka: "Kuhinja nedostupna — narudžba je spremlena kod konobara." };
    }
    finally {
        clearTimeout(timeout);
    }
}
async function zabiljeziManagementSync(payload) {
    const base = process.env.MANAGEMENT_HTTP_URL ?? "http://management-service:3001";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        await fetch(`${base}/internal/narudzba-zapis`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                narudzbaId: payload.narudzbaId,
                imeStola: payload.imeStola,
                ukupno: payload.ukupno,
            }),
            signal: controller.signal,
        });
    }
    catch {
        /* management pad — konobari i dalje rade */
    }
    finally {
        clearTimeout(timeout);
    }
}

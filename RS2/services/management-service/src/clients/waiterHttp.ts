import type { Jelo } from "../types";

export async function pushJelovnikNaKonobare(jelovnik: Jelo[]): Promise<boolean> {
  const base = process.env.WAITER_HTTP_URL ?? "http://waiter-service:3002";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const odgovor = await fetch(`${base}/internal/jelovnik`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jelovnik }),
      signal: controller.signal,
    });
    return odgovor.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
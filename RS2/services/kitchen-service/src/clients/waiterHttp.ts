import type { NarudzbaKuhinjaStatus } from "../aggregateStatus";

export async function obavijestiWaiterStatus(
  narudzbaId: number,
  statusKuhinje: NarudzbaKuhinjaStatus,
): Promise<void> {
  const base = process.env.WAITER_HTTP_URL ?? "http://waiter-service:3002";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`${base}/internal/status-kuhinje`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ narudzbaId, statusKuhinje }),
      signal: controller.signal,
    });
  } catch {
    /* konobar i dalje može osvježiti ručno */
  } finally {
    clearTimeout(timeout);
  }
}
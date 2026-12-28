import type {
  CommunicationMode,
  Health,
  Izvjestaj,
  Jelo,
  Narudzba,
  Ticket,
} from "./types";

const GATEWAY = import.meta.env.VITE_API_URL ?? "http://localhost:8080/api";

const management = `${GATEWAY}/management`;
const waiter = `${GATEWAY}/waiter`;
const kitchen = `${GATEWAY}/kitchen`;

async function getJson<T>(url: string): Promise<T> {
  const odgovor = await fetch(url);
  if (!odgovor.ok) {
    throw new Error(`HTTP ${odgovor.status}`);
  }
  return odgovor.json() as Promise<T>;
}

export function healthManagement() {
  return getJson<Health>(`${management}/health`);
}

export function healthWaiter() {
  return getJson<Health>(`${waiter}/health`);
}

export function healthKitchen() {
  return getJson<Health>(`${kitchen}/health`);
}

export function dohvatiJelovnikKonobar() {
  return getJson<Jelo[]>(`${waiter}/jelovnik`);
}

export async function syncJelovnikKonobara() {
  const odgovor = await fetch(`${waiter}/jelovnik/sync`, { method: "POST" });
  if (!odgovor.ok) {
    throw new Error(`HTTP ${odgovor.status}`);
  }
  return odgovor.json() as Promise<{ azurirano: number }>;
}

export function dohvatiNarudzbe() {
  return getJson<Narudzba[]>(`${waiter}/narudzbe`);
}

export async function posaljiNarudzbu(tijelo: {
  ime_stola: string;
  stavke: { jeloId: number; kolicina: number }[];
}) {
  const odgovor = await fetch(`${waiter}/narudzbe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tijelo),
  });
  if (!odgovor.ok) {
    let poruka = `HTTP ${odgovor.status}`;
    try {
      const body = (await odgovor.json()) as { greska?: string };
      if (body.greska) {
        poruka = body.greska;
      }
    } catch {
      /* prazan odgovor */
    }
    throw new Error(poruka);
  }
  return odgovor.json();
}

export function dohvatiJelovnikManagement() {
  return getJson<Jelo[]>(`${management}/jelovnik`);
}

export async function dodajJelo(tijelo: {
  naziv: string;
  kategorija: string;
  cijena: number;
}) {
  const odgovor = await fetch(`${management}/jelovnik`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tijelo),
  });
  if (!odgovor.ok) {
    throw new Error(`HTTP ${odgovor.status}`);
  }
  return odgovor.json() as Promise<Jelo>;
}

export function dohvatiIzvjestaj() {
  return getJson<Izvjestaj>(`${management}/izvjestaji`);
}

export function dohvatiKomunikaciju() {
  return getJson<{ mode: CommunicationMode }>(`${management}/postavke/komunikacija`);
}

export async function postaviKomunikaciju(mode: CommunicationMode) {
  const odgovor = await fetch(`${management}/postavke/komunikacija`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  if (!odgovor.ok) {
    throw new Error(`HTTP ${odgovor.status}`);
  }
  return odgovor.json() as Promise<{ mode: CommunicationMode }>;
}

export function dohvatiTickets(status?: string) {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return getJson<Ticket[]>(`${kitchen}/tickets${q}`);
}

export async function promijeniStatusTicket(id: number, status: Ticket["status"]) {
  const odgovor = await fetch(`${kitchen}/tickets/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!odgovor.ok) {
    throw new Error(`HTTP ${odgovor.status}`);
  }
  return odgovor.json() as Promise<Ticket>;
}

export { GATEWAY };
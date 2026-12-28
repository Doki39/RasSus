import type { Jelo } from "./types";

function potpis(jelovnik: Jelo[]): string {
  return [...jelovnik]
    .sort((a, b) => a.id - b.id)
    .map((j) => `${j.id}:${j.naziv}:${j.kategorija}:${j.cijena}`)
    .join("|");
}

export function jelovniciSuRazliciti(management: Jelo[], konobar: Jelo[]): boolean {
  return potpis(management) !== potpis(konobar);
}
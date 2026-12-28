import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  dodajJelo,
  dohvatiIzvjestaj,
  dohvatiJelovnikKonobar,
  dohvatiJelovnikManagement,
  dohvatiNarudzbe,
  dohvatiTickets,
  GATEWAY,
  healthKitchen,
  healthManagement,
  healthWaiter,
  posaljiNarudzbu,
  promijeniStatusTicket,
} from "./api";
import type { Health, Izvjestaj, Jelo, Narudzba, Ticket } from "./types";
import "./App.css";

type Tab = "konobar" | "kuhinja" | "management";

const KATEGORIJE = ["Predjelo", "Glavno jelo", "Desert", "Piće"];

function App() {
  const [tab, setTab] = useState<Tab>("konobar");
  const [health, setHealth] = useState<{ m?: Health; w?: Health; k?: Health }>({});
  const [greska, setGreska] = useState("");

  const [jelovnik, setJelovnik] = useState<Jelo[]>([]);
  const [narudzbe, setNarudzbe] = useState<Narudzba[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [izvjestaj, setIzvjestaj] = useState<Izvjestaj | null>(null);
  const [managementJelovnik, setManagementJelovnik] = useState<Jelo[]>([]);

  const [imeStola, setImeStola] = useState("");
  const [kolicine, setKolicine] = useState<Record<number, number>>({});
  const [novoJelo, setNovoJelo] = useState({
    naziv: "",
    kategorija: "Glavno jelo",
    cijena: "",
  });

  const grupe = useMemo(() => {
    const mapa = new Map<string, Jelo[]>();
    for (const jelo of jelovnik) {
      const lista = mapa.get(jelo.kategorija) ?? [];
      lista.push(jelo);
      mapa.set(jelo.kategorija, lista);
    }
    return KATEGORIJE.filter((k) => mapa.has(k)).map((kategorija) => ({
      kategorija,
      stavke: mapa.get(kategorija) ?? [],
    }));
  }, [jelovnik]);

  const ukupnoKosarica = useMemo(
    () =>
      jelovnik.reduce((sum, jelo) => sum + jelo.cijena * (kolicine[jelo.id] ?? 0), 0),
    [jelovnik, kolicine],
  );

  async function osvjeziHealth() {
    const [m, w, k] = await Promise.allSettled([
      healthManagement(),
      healthWaiter(),
      healthKitchen(),
    ]);
    setHealth({
      m: m.status === "fulfilled" ? m.value : undefined,
      w: w.status === "fulfilled" ? w.value : undefined,
      k: k.status === "fulfilled" ? k.value : undefined,
    });
  }

  async function ucitajKonobar() {
    const [j, n] = await Promise.all([dohvatiJelovnikKonobar(), dohvatiNarudzbe()]);
    setJelovnik(j);
    setNarudzbe(n);
  }

  async function ucitajKuhinja() {
    setTickets(await dohvatiTickets());
  }

  async function ucitajManagement() {
    const [j, i] = await Promise.all([dohvatiJelovnikManagement(), dohvatiIzvjestaj()]);
    setManagementJelovnik(j);
    setIzvjestaj(i);
  }

  async function ucitajAktivniTab() {
    setGreska("");
    try {
      if (tab === "konobar") {
        await ucitajKonobar();
      } else if (tab === "kuhinja") {
        await ucitajKuhinja();
      } else {
        await ucitajManagement();
      }
    } catch {
      setGreska(`Podaci za ${tab} nisu dostupni (servis ili gateway).`);
    }
  }

  useEffect(() => {
    void osvjeziHealth();
    const id = setInterval(() => void osvjeziHealth(), 10000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    void ucitajAktivniTab();
  }, [tab]);

  function promijeniKolicinu(jeloId: number, delta: number) {
    setKolicine((prev) => {
      const trenutno = prev[jeloId] ?? 0;
      const novo = Math.max(0, trenutno + delta);
      const next = { ...prev };
      if (novo === 0) {
        delete next[jeloId];
      } else {
        next[jeloId] = novo;
      }
      return next;
    });
  }

  async function naruci(e: FormEvent) {
    e.preventDefault();
    const stavke = Object.entries(kolicine)
      .filter(([, k]) => k > 0)
      .map(([jeloId, kolicina]) => ({ jeloId: Number(jeloId), kolicina }));
    if (stavke.length === 0) {
      setGreska("Odaberi barem jednu stavku.");
      return;
    }
    try {
      await posaljiNarudzbu({ ime_stola: imeStola.trim(), stavke });
      setImeStola("");
      setKolicine({});
      await ucitajKonobar();
      setGreska("");
    } catch {
      setGreska("Narudžba nije poslana.");
    }
  }

  async function dodajJeloSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await dodajJelo({
        naziv: novoJelo.naziv,
        kategorija: novoJelo.kategorija,
        cijena: Number(novoJelo.cijena),
      });
      setNovoJelo({ naziv: "", kategorija: "Glavno jelo", cijena: "" });
      await ucitajManagement();
    } catch {
      setGreska("Jelo nije dodano.");
    }
  }

  async function ticketStatus(id: number, status: Ticket["status"]) {
    try {
      await promijeniStatusTicket(id, status);
      await ucitajKuhinja();
    } catch {
      setGreska("Status nije ažuriran.");
    }
  }

  return (
    <main>
      <header>
        <p className="kicker">RS2 · mikroservisi</p>
        <h1>Restoran RasSus</h1>
        <p>
          Gateway: <code>{GATEWAY}</code>
        </p>
        <div className="health-row">
          <span className={`pill ${health.m?.status === "ok" ? "ok" : "bad"}`}>
            Management {health.m?.komunikacija ?? "?"}
          </span>
          <span className={`pill ${health.w?.status === "ok" ? "ok" : "bad"}`}>
            Konobari {health.w?.komunikacija ?? "?"}
          </span>
          <span className={`pill ${health.k?.status === "ok" ? "ok" : "bad"}`}>
            Kuhinja {health.k?.komunikacija ?? "?"}
          </span>
        </div>
      </header>

      <nav className="tabs">
        {(["konobar", "kuhinja", "management"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>

      {greska ? <p className="error">{greska}</p> : null}

      {tab === "konobar" ? (
        <>
          <section>
            <h2>Nova narudžba</h2>
            <form onSubmit={naruci}>
              <label>
                Ime stola
                <input
                  value={imeStola}
                  onChange={(e) => setImeStola(e.target.value)}
                  required
                />
              </label>
              <ul className="odabir">
                {grupe.flatMap((g) =>
                  g.stavke.map((jelo) => (
                    <li key={jelo.id}>
                      <span>
                        {jelo.naziv} · {jelo.cijena.toFixed(2)} €
                      </span>
                      <div className="stepper">
                        <button
                          type="button"
                          className="stepper-btn"
                          onClick={() => promijeniKolicinu(jelo.id, -1)}
                        >
                          −
                        </button>
                        <span>{kolicine[jelo.id] ?? 0}</span>
                        <button
                          type="button"
                          className="stepper-btn"
                          onClick={() => promijeniKolicinu(jelo.id, 1)}
                        >
                          +
                        </button>
                      </div>
                    </li>
                  )),
                )}
              </ul>
              <p>Ukupno: {ukupnoKosarica.toFixed(2)} €</p>
              <button type="submit">Pošalji narudžbu</button>
            </form>
          </section>
          <section>
            <h2>Narudžbe (konobari)</h2>
            <ul className="kartica-lista">
              {narudzbe.map((n) => (
                <li key={n.id} className="kartica">
                  #{n.id} · {n.ime_stola} · {n.ukupno.toFixed(2)} €
                  {n.predano_kuhinji ? " · predano kuhinji" : ""}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      {tab === "kuhinja" ? (
        <section>
          <h2>Ticketi</h2>
          <ul className="kartica-lista">
            {tickets.map((t) => (
              <li key={t.id} className="kartica">
                #{t.id} · stol {t.ime_stola} · {t.jelo_naziv} × {t.kolicina} ·{" "}
                <strong>{t.status}</strong>
                <div className="row-actions">
                  <button type="button" onClick={() => ticketStatus(t.id, "U_PRIPREMI")}>
                    U pripremi
                  </button>
                  <button type="button" onClick={() => ticketStatus(t.id, "GOTOVO")}>
                    Gotovo
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tab === "management" ? (
        <>
          <section>
            <h2>Izvještaj</h2>
            {izvjestaj ? (
              <p>
                Jela: {izvjestaj.broj_jela} · Narudžbe: {izvjestaj.broj_narudzbi} · Promet:{" "}
                {izvjestaj.ukupni_promet.toFixed(2)} €
              </p>
            ) : null}
          </section>
          <section>
            <h2>Dodaj jelo</h2>
            <form onSubmit={dodajJeloSubmit}>
              <label>
                Naziv
                <input
                  value={novoJelo.naziv}
                  onChange={(e) => setNovoJelo({ ...novoJelo, naziv: e.target.value })}
                  required
                />
              </label>
              <label>
                Kategorija
                <input
                  value={novoJelo.kategorija}
                  onChange={(e) => setNovoJelo({ ...novoJelo, kategorija: e.target.value })}
                  required
                />
              </label>
              <label>
                Cijena
                <input
                  value={novoJelo.cijena}
                  onChange={(e) => setNovoJelo({ ...novoJelo, cijena: e.target.value })}
                  required
                />
              </label>
              <button type="submit">Spremi</button>
            </form>
          </section>
          <section>
            <h2>Jelovnik (management)</h2>
            <ul className="kartica-lista">
              {managementJelovnik.map((j) => (
                <li key={j.id} className="kartica">
                  {j.naziv} · {j.kategorija} · {j.cijena.toFixed(2)} €
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </main>
  );
}

export default App;
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  dodajJelo,
  dohvatiIzvjestaj,
  dohvatiJelovnikKonobar,
  dohvatiJelovnikManagement,
  dohvatiKomunikaciju,
  dohvatiNarudzbe,
  dohvatiTickets,
  GATEWAY,
  healthKitchen,
  healthManagement,
  healthWaiter,
  posaljiNarudzbu,
  postaviKomunikaciju,
  promijeniStatusTicket,
  syncJelovnikKonobara,
} from "./api";
import { jelovniciSuRazliciti } from "./jelovnikCompare";
import { klasaStatusaKuhinje, oznakaStatusaKuhinje } from "./statusKuhinje";
import type {
  CommunicationMode,
  Health,
  Izvjestaj,
  Jelo,
  Narudzba,
  Ticket,
} from "./types";
import "./App.css";

type Tab = "konobar" | "kuhinja" | "management";

const KATEGORIJE = ["Predjelo", "Glavno jelo", "Desert", "Piće"];

const KUHINJA_REDOVI: { status: Ticket["status"]; naslov: string }[] = [
  { status: "NOVO", naslov: "Novo" },
  { status: "U_PRIPREMI", naslov: "U pripremi" },
  { status: "GOTOVO", naslov: "Gotovo" },
];

function App() {
  const [tab, setTab] = useState<Tab>("konobar");
  const [health, setHealth] = useState<{ m?: Health; w?: Health; k?: Health }>({});
  const [greska, setGreska] = useState("");
  const [komunikacija, setKomunikacija] = useState<CommunicationMode>("sync");
  const [komunikacijaUcitava, setKomunikacijaUcitava] = useState(false);

  const [jelovnik, setJelovnik] = useState<Jelo[]>([]);
  const [narudzbe, setNarudzbe] = useState<Narudzba[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [izvjestaj, setIzvjestaj] = useState<Izvjestaj | null>(null);
  const [managementJelovnik, setManagementJelovnik] = useState<Jelo[]>([]);
  const [konobarJelovnikPregled, setKonobarJelovnikPregled] = useState<Jelo[]>([]);
  const [syncMenijaUcitava, setSyncMenijaUcitava] = useState(false);

  const [imeStola, setImeStola] = useState("");
  const [kolicine, setKolicine] = useState<Record<number, number>>({});
  const [saljemNarudzbu, setSaljemNarudzbu] = useState(false);
  const [narudzbaPoruka, setNarudzbaPoruka] = useState("");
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

  const imaStavki = useMemo(
    () => Object.values(kolicine).some((k) => k > 0),
    [kolicine],
  );

  const imeStolaOk = imeStola.trim().length > 0;

  const mozeNaruciti = imaStavki && imeStolaOk && jelovnik.length > 0;

  const ticketsPoStatusu = useMemo(() => {
    const mapa = new Map<Ticket["status"], Ticket[]>();
    for (const red of KUHINJA_REDOVI) {
      mapa.set(red.status, []);
    }
    for (const ticket of tickets) {
      const lista = mapa.get(ticket.status) ?? [];
      lista.push(ticket);
      mapa.set(ticket.status, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => a.id - b.id);
    }
    return mapa;
  }, [tickets]);

  const narudzbaUpozorenja = useMemo(() => {
    const poruke: string[] = [];
    if (!imeStolaOk) {
      poruke.push("Unesi ime stola.");
    }
    if (!imaStavki) {
      poruke.push("Odaberi barem jednu stavku s količinom većom od 0.");
    }
    if (jelovnik.length === 0) {
      poruke.push("Jelovnik je prazan — syncaj meni u managementu.");
    }
    return poruke;
  }, [imeStolaOk, imaStavki, jelovnik.length]);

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
    const [j, i, k] = await Promise.all([
      dohvatiJelovnikManagement(),
      dohvatiIzvjestaj(),
      dohvatiJelovnikKonobar(),
    ]);
    setManagementJelovnik(j);
    setIzvjestaj(i);
    setKonobarJelovnikPregled(k);
  }

  const meniKonobaraZastario = useMemo(
    () => jelovniciSuRazliciti(managementJelovnik, konobarJelovnikPregled),
    [managementJelovnik, konobarJelovnikPregled],
  );

  async function azurirajMeniKonobara() {
    setSyncMenijaUcitava(true);
    setGreska("");
    try {
      await syncJelovnikKonobara();
      await ucitajManagement();
    } catch {
      setGreska("Meni konobara nije ažuriran (gRPC/management nedostupan?).");
    } finally {
      setSyncMenijaUcitava(false);
    }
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

  async function ucitajKomunikaciju() {
    try {
      const { mode } = await dohvatiKomunikaciju();
      setKomunikacija(mode);
    } catch {
      setKomunikacija("sync");
    }
  }

  async function promijeniKomunikaciju(mode: CommunicationMode) {
    if (mode === komunikacija || komunikacijaUcitava) {
      return;
    }
    setKomunikacijaUcitava(true);
    setGreska("");
    try {
      const odgovor = await postaviKomunikaciju(mode);
      setKomunikacija(odgovor.mode);
      await osvjeziHealth();
    } catch {
      setGreska("Način komunikacije nije promijenjen.");
    } finally {
      setKomunikacijaUcitava(false);
    }
  }

  useEffect(() => {
    void ucitajKomunikaciju();
    void osvjeziHealth();
    const id = setInterval(() => void osvjeziHealth(), 10000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    void ucitajAktivniTab();
  }, [tab]);

  useEffect(() => {
    if (tab !== "konobar") {
      return;
    }
    const id = setInterval(() => {
      void ucitajKonobar().catch(() => undefined);
    }, 4000);
    return () => clearInterval(id);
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
    if (!mozeNaruciti) {
      return;
    }
    const stavke = Object.entries(kolicine)
      .filter(([, k]) => k > 0)
      .map(([jeloId, kolicina]) => ({ jeloId: Number(jeloId), kolicina }));

    setSaljemNarudzbu(true);
    setNarudzbaPoruka("");
    setGreska("");
    try {
      await posaljiNarudzbu({ ime_stola: imeStola.trim(), stavke });
      setImeStola("");
      setKolicine({});
      setNarudzbaPoruka("Narudžba je poslana.");
      await ucitajKonobar();
    } catch (err) {
      const poruka = err instanceof Error ? err.message : "Narudžba nije poslana.";
      setNarudzbaPoruka(poruka);
    } finally {
      setSaljemNarudzbu(false);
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
      if (tab === "konobar") {
        await ucitajKonobar();
      }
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
        <div className="header-bar">
          <div>
            <p className="kicker">RS2 · mikroservisi</p>
            <h1>Restoran RasSus</h1>
          </div>
          <div className="komunikacija-toggle" role="group" aria-label="Način komunikacije">
            <span className="komunikacija-label">Komunikacija</span>
            <button
              type="button"
              className={komunikacija === "sync" ? "active" : ""}
              disabled={komunikacijaUcitava}
              onClick={() => void promijeniKomunikaciju("sync")}
            >
              Sinkrono
            </button>
            <button
              type="button"
              className={komunikacija === "async" ? "active" : ""}
              disabled={komunikacijaUcitava}
              onClick={() => void promijeniKomunikaciju("async")}
            >
              Asinkrono
            </button>
          </div>
        </div>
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
            <form onSubmit={naruci} noValidate>
              <label className={!imeStolaOk && imeStola.length > 0 ? "label-invalid" : ""}>
                Ime stola
                <input
                  value={imeStola}
                  onChange={(e) => {
                    setImeStola(e.target.value);
                    setNarudzbaPoruka("");
                  }}
                  placeholder="npr. Stol 5"
                  className={!imeStolaOk ? "input-neispunjeno" : "input-ok"}
                  aria-invalid={!imeStolaOk}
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
              <button
                type="submit"
                className={`submit-narudzba ${mozeNaruciti ? "ready" : "invalid"}`}
                disabled={saljemNarudzbu}
              >
                {saljemNarudzbu ? "Šaljem…" : "Pošalji narudžbu"}
              </button>
              {!mozeNaruciti ? (
                <p className="narudzba-validacija error" role="alert">
                  {narudzbaUpozorenja.join(" ")}
                </p>
              ) : null}
              {narudzbaPoruka ? (
                <p
                  className={`narudzba-validacija ${narudzbaPoruka.includes("poslana") ? "ok" : "error"}`}
                  role="status"
                >
                  {narudzbaPoruka}
                </p>
              ) : null}
            </form>
          </section>
          <section>
            <h2>Narudžbe (konobari)</h2>
            <ul className="kartica-lista">
              {narudzbe.map((n) => {
                const status = n.status_kuhinje ?? (n.predano_kuhinji ? "PREDANO" : "POSLANO");
                return (
                  <li key={n.id} className="kartica narudzba-red">
                    <div className="narudzba-red-zaglavlje">
                      <span>
                        #{n.id} · {n.ime_stola} · {n.ukupno.toFixed(2)} €
                      </span>
                      <span className={`status-kuhinje ${klasaStatusaKuhinje(status)}`}>
                        {oznakaStatusaKuhinje(status)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : null}

      {tab === "kuhinja" ? (
        <section>
          <h2>Ticketi</h2>
          <div className="kuhinja-kolumne">
            {KUHINJA_REDOVI.map(({ status, naslov }) => {
              const lista = ticketsPoStatusu.get(status) ?? [];
              return (
                <div key={status} className={`kuhinja-kolumna kuhinja-kolumna-${status}`}>
                  <h3>
                    {naslov} <span className="broj">{lista.length}</span>
                  </h3>
                  <ul className="kartica-lista">
                    {lista.length === 0 ? (
                      <li className="kartica prazno">Nema stavki</li>
                    ) : (
                      lista.map((t) => (
                        <li key={t.id} className="kartica">
                          <div>
                            Narudžba #{t.narudzba_id} · stol {t.ime_stola}
                          </div>
                          <ul className="ticket-stavke">
                            {(t.stavke ?? []).map((s) => (
                              <li key={s.jeloId}>
                                {s.naziv} × {s.kolicina}
                              </li>
                            ))}
                          </ul>
                          {status !== "GOTOVO" ? (
                            <div className="row-actions">
                              {status === "NOVO" ? (
                                <button
                                  type="button"
                                  onClick={() => ticketStatus(t.id, "U_PRIPREMI")}
                                >
                                  U pripremi
                                </button>
                              ) : null}
                              {status === "U_PRIPREMI" ? (
                                <button type="button" onClick={() => ticketStatus(t.id, "GOTOVO")}>
                                  Gotovo
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === "management" ? (
        <>
          {meniKonobaraZastario ? (
            <section className="upozorenje-meni">
              <p>
                <strong>Upozorenje:</strong> meni kod konobara ({konobarJelovnikPregled.length}{" "}
                stavki) nije usklađen s management jelovnikom ({managementJelovnik.length}{" "}
                stavki).
              </p>
              <button
                type="button"
                disabled={syncMenijaUcitava}
                onClick={() => void azurirajMeniKonobara()}
              >
                {syncMenijaUcitava ? "Ažuriranje…" : "Ažuriraj meni konobara"}
              </button>
            </section>
          ) : null}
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
import cors from "cors";
import express from "express";
import {
  clearCommunicationModeCache,
  resolveCommunicationMode,
} from "./clients/communicationMode";
import { zabiljeziManagementSync, predajKuhinjiSync } from "./clients/kitchenHttp";
import { listMenuGrpc, validateItemsGrpc } from "./clients/managementGrpc";
import {
  createNarudzba,
  getJelovnikCache,
  getNarudzbe,
  oznaciPredanoKuhinji,
  pingDatabase,
  postaviStatusKuhinje,
  replaceJelovnikCache,
  upsertJelovnikCache,
  validateFromCache,
} from "./db/repository";
import { setupDatabase } from "./db/setup";
import { consumeEvents, publishEvent } from "./messaging/rabbit";
import type { NovaNarudzba, StatusKuhinje } from "./types";

const app = express();
const port = Number(process.env.PORT) || 3002;

app.use(cors());
app.use(express.json());

app.get("/", async (_req, res) => {
  res.json({
    servis: "waiter-service",
    uloga: "konobari",
    komunikacija: await resolveCommunicationMode(),
    rute: ["/health", "/jelovnik", "/narudzbe"],
  });
});

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({
      status: "ok",
      servis: "waiter",
      db: "connected",
      komunikacija: await resolveCommunicationMode(),
      vrijeme: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      servis: "waiter",
      db: "disconnected",
      vrijeme: new Date().toISOString(),
    });
  }
});

app.put("/internal/jelovnik", async (req, res) => {
  const tijelo = req.body as {
    jelovnik: { id: number; naziv: string; kategorija: string; cijena: number }[];
  };
  if (!Array.isArray(tijelo.jelovnik)) {
    res.status(400).json({ greska: "Neispravan jelovnik." });
    return;
  }
  try {
    await replaceJelovnikCache(tijelo.jelovnik);
    res.json({ azurirano: tijelo.jelovnik.length });
  } catch {
    res.status(500).json({ greska: "Greška pri spremanju cachea." });
  }
});

app.post("/jelovnik/sync", async (_req, res) => {
  try {
    const jelovnik = await listMenuGrpc();
    await replaceJelovnikCache(jelovnik);
    res.json({ azurirano: jelovnik.length });
  } catch {
    res.status(503).json({
      greska: "Management (gRPC) nedostupan — koristi se postojeći cache.",
    });
  }
});

app.get("/jelovnik", async (_req, res) => {
  try {
    let jelovnik = await getJelovnikCache();
    if (jelovnik.length === 0) {
      try {
        const remote = await listMenuGrpc();
        await upsertJelovnikCache(remote);
        jelovnik = remote;
      } catch {
        res.status(503).json({
          greska: "Jelovnik prazan i management nedostupan.",
        });
        return;
      }
    }
    res.json(jelovnik);
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
  }
});

app.post("/internal/status-kuhinje", async (req, res) => {
  const { narudzbaId, statusKuhinje } = req.body as {
    narudzbaId: number;
    statusKuhinje: StatusKuhinje;
  };
  const valjano = ["POSLANO", "PREDANO", "U_PRIPREMI", "GOTOVO"].includes(statusKuhinje);
  if (!narudzbaId || !valjano) {
    res.status(400).json({ greska: "Neispravan status." });
    return;
  }
  try {
    await postaviStatusKuhinje(narudzbaId, statusKuhinje);
    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ greska: "Greška pri ažuriranju statusa." });
  }
});

app.get("/narudzbe", async (_req, res) => {
  try {
    res.json(await getNarudzbe());
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju narudžbi." });
  }
});

app.post("/narudzbe", async (req, res) => {
  const tijelo = req.body as NovaNarudzba;
  const imeStola = tijelo.ime_stola?.trim();

  if (!imeStola || !Array.isArray(tijelo.stavke)) {
    res.status(400).json({ greska: "Neispravna narudžba." });
    return;
  }

  const komunikacija = await resolveCommunicationMode();

  const ulaz = tijelo.stavke.map((s) => {
    const red = s as { jeloId?: number; jelo_id?: number; kolicina: number };
    return {
      jeloId: Number(red.jeloId ?? red.jelo_id),
      kolicina: Number(red.kolicina),
    };
  });

  if (ulaz.some((s) => !Number.isFinite(s.jeloId) || s.jeloId <= 0)) {
    res.status(400).json({ greska: "Svaka stavka mora imati valjani jeloId." });
    return;
  }

  let validacija: Awaited<ReturnType<typeof validateItemsGrpc>>;
  let izvor = "grpc";

  try {
    validacija = await validateItemsGrpc(ulaz);
  } catch {
    validacija = await validateFromCache(ulaz);
    izvor = "cache";
  }

  if (!validacija.valid) {
    res.status(400).json({ greska: validacija.poruka });
    return;
  }

  try {
    const narudzba = await createNarudzba(tijelo, validacija.stavke, validacija.ukupno);

    let kuhinja: { ok: boolean; poruka: string };
    if (komunikacija === "async") {
      await publishEvent("order.created", {
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        ukupno: narudzba.ukupno,
        stavke: narudzba.stavke.map((s) => ({
          jeloId: s.jeloId,
          naziv: s.naziv,
          kolicina: s.kolicina,
        })),
      });
      kuhinja = { ok: true, poruka: "Event order.created objavljen (async)." };
      await oznaciPredanoKuhinji(narudzba.id);
    } else {
      kuhinja = await predajKuhinjiSync({
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        stavke: narudzba.stavke.map((s) => ({
          jeloId: s.jeloId,
          naziv: s.naziv,
          kolicina: s.kolicina,
        })),
      });
      if (kuhinja.ok) {
        await oznaciPredanoKuhinji(narudzba.id);
      }
      await zabiljeziManagementSync({
        narudzbaId: narudzba.id,
        imeStola: narudzba.ime_stola,
        ukupno: narudzba.ukupno,
      });
    }

    res.status(201).json({
      ...narudzba,
      predano_kuhinji: kuhinja.ok || komunikacija === "async",
      validacija_izvor: izvor,
      kuhinja,
      komunikacija,
    });
  } catch {
    res.status(500).json({ greska: "Greška pri spremanju narudžbe." });
  }
});

async function start() {
  await setupDatabase();

  try {
    const jelovnik = await listMenuGrpc();
    await replaceJelovnikCache(jelovnik);
  } catch {
    console.warn("Početni sync jelovnika nije uspio — koristit će se cache ili retry.");
  }

  await consumeEvents("menu.updated", "waiter.menu.updated", async (payload) => {
    const data = payload as {
      jelovnik: { id: number; naziv: string; kategorija: string; cijena: number }[];
    };
    await replaceJelovnikCache(data.jelovnik ?? []);
  });

  await consumeEvents("settings.komunikacija", "waiter.settings.komunikacija", async () => {
    clearCommunicationModeCache();
  });

  app.listen(port, () => {
    console.log(`Waiter HTTP na ${port}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
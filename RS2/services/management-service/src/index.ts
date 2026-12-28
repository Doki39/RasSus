import cors from "cors";
import express from "express";
import {
  createJelo,
  getIzvjestaj,
  getJeloById,
  getJelovnik,
  getKomunikacijaMode,
  pingDatabase,
  setKomunikacijaMode,
  zabiljeziNarudzbu,
} from "./db/repository";
import { setupDatabase } from "./db/setup";
import { pushJelovnikNaKonobare } from "./clients/waiterHttp";
import { startGrpcServer } from "./grpc/server";
import { consumeEvents, publishEvent } from "./messaging/rabbit";
import type { CommunicationMode, Jelo, NovoJelo } from "./types";

const app = express();
const httpPort = Number(process.env.PORT) || 3001;
const grpcPort = Number(process.env.GRPC_PORT) || 50051;

app.use(cors());
app.use(express.json());

app.get("/", async (_req, res) => {
  res.json({
    servis: "management-service",
    uloga: "menadžment",
    komunikacija: await getKomunikacijaMode(),
    rute: ["/health", "/jelovnik", "/izvjestaji", "/postavke/komunikacija"],
    grpc: ["ListMenu", "GetDish", "ValidateItems"],
  });
});

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({
      status: "ok",
      servis: "management",
      db: "connected",
      komunikacija: await getKomunikacijaMode(),
      vrijeme: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      servis: "management",
      db: "disconnected",
      vrijeme: new Date().toISOString(),
    });
  }
});

app.get("/postavke/komunikacija", async (_req, res) => {
  try {
    res.json({ mode: await getKomunikacijaMode() });
  } catch {
    res.status(500).json({ greska: "Greška pri čitanju postavke." });
  }
});

app.put("/postavke/komunikacija", async (req, res) => {
  const mode = req.body?.mode as string;
  if (mode !== "sync" && mode !== "async") {
    res.status(400).json({ greska: "mode mora biti 'sync' ili 'async'." });
    return;
  }
  try {
    const spremljeno = await setKomunikacijaMode(mode as CommunicationMode);
    await publishEvent("settings.komunikacija", { mode: spremljeno });
    res.json({ mode: spremljeno });
  } catch {
    res.status(500).json({ greska: "Greška pri spremanju postavke." });
  }
});

app.get("/jelovnik", async (_req, res) => {
  try {
    res.json(await getJelovnik());
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju jelovnika." });
  }
});

app.get("/jelovnik/:id", async (req, res) => {
  try {
    const jelo = await getJeloById(Number(req.params.id));
    if (!jelo) {
      res.status(404).json({ greska: "Stavka nije pronađena." });
      return;
    }
    res.json(jelo);
  } catch {
    res.status(500).json({ greska: "Greška pri dohvaćanju stavke." });
  }
});

async function propagirajJelovnik(jelovnik: Jelo[]): Promise<void> {
  const pushano = await pushJelovnikNaKonobare(jelovnik);
  if (!pushano) {
    console.warn("HTTP push jelovnika na konobare nije uspio — pokušaj RabbitMQ event.");
  }
  await publishEvent("menu.updated", { jelovnik });
}

app.post("/jelovnik", async (req, res) => {
  const tijelo = req.body as NovoJelo;
  if (!tijelo.naziv?.trim() || !tijelo.kategorija?.trim() || Number(tijelo.cijena) <= 0) {
    res.status(400).json({ greska: "Neispravno jelo." });
    return;
  }
  try {
    const jelo = await createJelo({
      naziv: tijelo.naziv,
      kategorija: tijelo.kategorija,
      cijena: Number(tijelo.cijena),
    });
    const jelovnik = await getJelovnik();
    await propagirajJelovnik(jelovnik);
    res.status(201).json(jelo);
  } catch {
    res.status(500).json({ greska: "Greška pri dodavanju jela." });
  }
});

app.get("/izvjestaji", async (_req, res) => {
  try {
    res.json(await getIzvjestaj());
  } catch {
    res.status(500).json({ greska: "Greška pri izvještaju." });
  }
});

app.post("/internal/narudzba-zapis", async (req, res) => {
  const { narudzbaId, imeStola, ukupno } = req.body as {
    narudzbaId: number;
    imeStola: string;
    ukupno: number;
  };
  if (!narudzbaId || !imeStola?.trim()) {
    res.status(400).json({ greska: "Neispravan zapis." });
    return;
  }
  try {
    await zabiljeziNarudzbu(narudzbaId, imeStola.trim(), Number(ukupno));
    res.status(201).json({ ok: true });
  } catch {
    res.status(500).json({ greska: "Greška pri zapisu." });
  }
});

async function start() {
  await setupDatabase();
  startGrpcServer(grpcPort);

  await consumeEvents("order.created", "management.order.created", async (payload) => {
    const data = payload as { narudzbaId: number; imeStola: string; ukupno: number };
    await zabiljeziNarudzbu(data.narudzbaId, data.imeStola, data.ukupno);
  });

  app.listen(httpPort, () => {
    console.log(`Management HTTP na ${httpPort}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
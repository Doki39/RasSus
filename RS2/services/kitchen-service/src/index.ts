import cors from "cors";
import express from "express";
import { aggregateNarudzbaStatus } from "./aggregateStatus";
import { obavijestiWaiterStatus } from "./clients/waiterHttp";
import { resolveCommunicationMode } from "./clients/communicationMode";
import {
  createTicketFromOrder,
  getTickets,
  getTicketsByNarudzbaId,
  pingDatabase,
  updateTicketStatus,
} from "./db/repository";
import { setupDatabase } from "./db/setup";
import { consumeEvents } from "./messaging/rabbit";
import type { TicketStatus } from "./types";

const app = express();
const port = Number(process.env.PORT) || 3003;

app.use(cors());
app.use(express.json());

app.get("/", async (_req, res) => {
  res.json({
    servis: "kitchen-service",
    uloga: "kuhinja",
    komunikacija: await resolveCommunicationMode(),
    rute: ["/health", "/tickets"],
  });
});

app.get("/health", async (_req, res) => {
  try {
    await pingDatabase();
    res.json({
      status: "ok",
      servis: "kitchen",
      db: "connected",
      komunikacija: await resolveCommunicationMode(),
      vrijeme: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: "error",
      servis: "kitchen",
      db: "disconnected",
      vrijeme: new Date().toISOString(),
    });
  }
});

app.get("/tickets", async (req, res) => {
  const status = req.query.status as TicketStatus | undefined;
  try {
    res.json(await getTickets(status));
  } catch {
    res.status(500).json({ greska: "Greška pri ticketima." });
  }
});

app.patch("/tickets/:id/status", async (req, res) => {
  const status = req.body.status as TicketStatus;
  if (!["NOVO", "U_PRIPREMI", "GOTOVO"].includes(status)) {
    res.status(400).json({ greska: "Neispravan status." });
    return;
  }
  try {
    const ticket = await updateTicketStatus(Number(req.params.id), status);
    if (!ticket) {
      res.status(404).json({ greska: "Ticket nije pronađen." });
      return;
    }
    const svi = await getTicketsByNarudzbaId(ticket.narudzba_id);
    const statusKuhinje = aggregateNarudzbaStatus(svi);
    await obavijestiWaiterStatus(ticket.narudzba_id, statusKuhinje);
    res.json(ticket);
  } catch {
    res.status(500).json({ greska: "Greška pri ažuriranju." });
  }
});

app.post("/internal/tickets", async (req, res) => {
  const tijelo = req.body as {
    narudzbaId: number;
    imeStola: string;
    stavke: { jeloId: number; naziv: string; kolicina: number }[];
  };
  if (!tijelo.narudzbaId || !tijelo.imeStola || !Array.isArray(tijelo.stavke)) {
    res.status(400).json({ greska: "Neispravan payload." });
    return;
  }
  try {
    const ticket = await createTicketFromOrder(tijelo);
    const statusKuhinje = aggregateNarudzbaStatus([ticket]);
    await obavijestiWaiterStatus(tijelo.narudzbaId, statusKuhinje);
    res.status(201).json({ ticket });
  } catch {
    res.status(500).json({ greska: "Greška pri kreiranju ticketova." });
  }
});

async function start() {
  await setupDatabase();

  await consumeEvents("order.created", "kitchen.order.created", async (payload) => {
    const data = payload as {
      narudzbaId: number;
      imeStola: string;
      stavke: { jeloId: number; naziv: string; kolicina: number }[];
    };
    const ticket = await createTicketFromOrder({
      narudzbaId: data.narudzbaId,
      imeStola: data.imeStola,
      stavke: data.stavke,
    });
    const statusKuhinje = aggregateNarudzbaStatus([ticket]);
    await obavijestiWaiterStatus(data.narudzbaId, statusKuhinje);
  });

  app.listen(port, () => {
    console.log(`Kitchen HTTP na ${port}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const aggregateStatus_1 = require("./aggregateStatus");
const waiterHttp_1 = require("./clients/waiterHttp");
const communicationMode_1 = require("./clients/communicationMode");
const repository_1 = require("./db/repository");
const setup_1 = require("./db/setup");
const rabbit_1 = require("./messaging/rabbit");
const app = (0, express_1.default)();
const port = Number(process.env.PORT) || 3003;
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get("/", async (_req, res) => {
    res.json({
        servis: "kitchen-service",
        uloga: "kuhinja",
        komunikacija: await (0, communicationMode_1.resolveCommunicationMode)(),
        rute: ["/health", "/tickets"],
    });
});
app.get("/health", async (_req, res) => {
    try {
        await (0, repository_1.pingDatabase)();
        res.json({
            status: "ok",
            servis: "kitchen",
            db: "connected",
            komunikacija: await (0, communicationMode_1.resolveCommunicationMode)(),
            vrijeme: new Date().toISOString(),
        });
    }
    catch {
        res.status(503).json({
            status: "error",
            servis: "kitchen",
            db: "disconnected",
            vrijeme: new Date().toISOString(),
        });
    }
});
app.get("/tickets", async (req, res) => {
    const status = req.query.status;
    try {
        res.json(await (0, repository_1.getTickets)(status));
    }
    catch {
        res.status(500).json({ greska: "Greška pri ticketima." });
    }
});
app.patch("/tickets/:id/status", async (req, res) => {
    const status = req.body.status;
    if (!["NOVO", "U_PRIPREMI", "GOTOVO"].includes(status)) {
        res.status(400).json({ greska: "Neispravan status." });
        return;
    }
    try {
        const ticket = await (0, repository_1.updateTicketStatus)(Number(req.params.id), status);
        if (!ticket) {
            res.status(404).json({ greska: "Ticket nije pronađen." });
            return;
        }
        const svi = await (0, repository_1.getTicketsByNarudzbaId)(ticket.narudzba_id);
        const statusKuhinje = (0, aggregateStatus_1.aggregateNarudzbaStatus)(svi);
        await (0, waiterHttp_1.obavijestiWaiterStatus)(ticket.narudzba_id, statusKuhinje);
        res.json(ticket);
    }
    catch {
        res.status(500).json({ greska: "Greška pri ažuriranju." });
    }
});
app.post("/internal/tickets", async (req, res) => {
    const tijelo = req.body;
    if (!tijelo.narudzbaId || !tijelo.imeStola || !Array.isArray(tijelo.stavke)) {
        res.status(400).json({ greska: "Neispravan payload." });
        return;
    }
    try {
        const ticket = await (0, repository_1.createTicketFromOrder)(tijelo);
        const statusKuhinje = (0, aggregateStatus_1.aggregateNarudzbaStatus)([ticket]);
        await (0, waiterHttp_1.obavijestiWaiterStatus)(tijelo.narudzbaId, statusKuhinje);
        res.status(201).json({ ticket });
    }
    catch {
        res.status(500).json({ greska: "Greška pri kreiranju ticketova." });
    }
});
async function start() {
    await (0, setup_1.setupDatabase)();
    await (0, rabbit_1.consumeEvents)("order.created", "kitchen.order.created", async (payload) => {
        const data = payload;
        const ticket = await (0, repository_1.createTicketFromOrder)({
            narudzbaId: data.narudzbaId,
            imeStola: data.imeStola,
            stavke: data.stavke,
        });
        const statusKuhinje = (0, aggregateStatus_1.aggregateNarudzbaStatus)([ticket]);
        await (0, waiterHttp_1.obavijestiWaiterStatus)(data.narudzbaId, statusKuhinje);
    });
    app.listen(port, () => {
        console.log(`Kitchen HTTP na ${port}`);
    });
}
start().catch((error) => {
    console.error(error);
    process.exit(1);
});

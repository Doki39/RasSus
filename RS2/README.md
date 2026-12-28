# RS2 — Restoran RasSus (mikroservisi)

Upgrade RS1: **management**, **konobari (waiter)**, **kuhinja (kitchen)**, nginx API gateway, tri PostgreSQL baze, **sinkrona** (HTTP + gRPC) i **asinkrona** (RabbitMQ) komunikacija.

## Preduvjeti

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- (opcionalno) **Make** — na Windowsu iste naredbe moguće i bez Makea (PowerShell / CMD); Make je dostupan npr. u Git Bashu

## Pokretanje mikroservisne aplikacije

### Brzo (preporučeno)

```bash
cd RS2
make up
```

Bez Makea (Windows):

```powershell
cd RS2
docker compose up -d --build
```

Čeka se da Postgres i RabbitMQ prođu healthcheck; zatim se dižu `management-service`, `waiter-service`, `kitchen-service`, `gateway` i `frontend`.

### Makefile — pregled ciljeva

| Naredba | Što radi |
|---------|----------|
| `make help` | Ispiše sve ciljeve |
| `make up` | `docker compose up -d --build` |
| `make up-sync` | Pokretanje s `COMMUNICATION_MODE=sync` (datoteka `.env.sync`) |
| `make up-async` | Pokretanje s `COMMUNICATION_MODE=async` (datoteka `.env.async`) |
| `make down` | Zaustavi stack |
| `make build` | Ponovni build slika |
| `make logs` | Prati logove backend servisa i gatewaya |
| `make restart` | Restart management + waiter + kitchen |
| `make ps` | Status containera |

### Sinkrono vs asinkrono

Način rada se **trajno** drži u bazi management servisa (`postavke`, ključ `komunikacija`):

| Način | Ponašanje narudžbe |
|-------|-------------------|
| **sync** | gRPC validacija → spremanje kod konobara → HTTP kuhinja + management |
| **async** | gRPC validacija → spremanje → RabbitMQ `order.created` |

**Promjena bez restarta Docker-a:**

- Frontend (gumbi **Sinkrono** / **Asinkrono** u zaglavlju), ili
- Postman: `PUT {{gateway_url}}/management/postavke/komunikacija` s tijelom `{ "mode": "sync" }` ili `"async"`

Varijabla `COMMUNICATION_MODE` u containerima (npr. `make up-async`) je **početni fallback** dok servisi ne pročitaju postavku s managementa.

### Zaustavi / očisti

```bash
make down
# ili: docker compose down
```

Ako Postgres pri prvom pokretanju ne inicijalizira baze: `docker compose down -v` pa ponovo `make up`.

## URL-ovi

| Resurs | URL |
|--------|-----|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:8080/api |
| Management | http://localhost:8080/api/management/health |
| Konobari (waiter) | http://localhost:8080/api/waiter/health |
| Kuhinja (kitchen) | http://localhost:8080/api/kitchen/health |
| RabbitMQ UI | http://localhost:15672 (guest / guest) |
| gRPC (Postman) | `localhost:50051` — vidi Postman ispod |

## Postman (HTTP + gRPC)

### Javni radni prostor (obavezno za predaju)

**Javni link:** *(zalijepi ovdje nakon sharea na Postmanu)*

```text
https://www.postman.com/...   ← Public workspace URL
```

Koraci:

1. [postman.com](https://www.postman.com/) → novi **workspace** → **Share** → **Public**
2. Import: `postman/RasSus-RS2.postman_collection.json`
3. Import: `postman/RasSus-RS2.postman_environment.json` (odaberi **RasSus RS2 Local**)
4. Public link workspacea kopiraj u odjeljak iznad

### Kolekcija (mapa po mikroservisima)

| Mapa | Sadržaj |
|------|---------|
| **Management (HTTP)** | health, jelovnik CRUD, izvještaji, GET/PUT `postavke/komunikacija` |
| **Konobari / Waiter (HTTP)** | jelovnik (cache), sync menija, narudžbe (`POST` jedna narudžba = više `stavke`) |
| **Kuhinja / Kitchen (HTTP)** | ticketi po narudžbi, PATCH status (`NOVO` → `U_PRIPREMI` → `GOTOVO`) |
| **Management gRPC** | upute; stvarni pozivi preko Postman gRPC (proto ispod) |

Sve HTTP rute idu preko gatewaya: varijabla `gateway_url` = `http://localhost:8080/api`.

### gRPC (`MenuService`)

1. Pokreni stack (`make up`)
2. Postman → **New** → **gRPC**
3. Import API: `RS2/proto/menu.proto`
4. Server: `localhost:50051`
5. Metode: `ListMenu`, `GetDish`, `ValidateItems`

Detalji i primjer `ValidateItems`: `postman/README.md`.

## Demonstracija pada servisa

```bash
docker compose stop management-service
```

Konobar i dalje može slati narudžbe (validacija iz cachea). Ponovno: `docker compose start management-service`.

```bash
docker compose stop kitchen-service
```

Narudžba ostaje kod konobara; u **sync** modu odgovor ima `kuhinja.ok: false`.

## Struktura repozitorija

```text
RS2/
├── docker-compose.yml
├── Makefile
├── .env.sync / .env.async      # COMMUNICATION_MODE za make up-sync / up-async
├── nginx/                       # API gateway
├── proto/menu.proto             # gRPC
├── services/
│   ├── management-service/
│   ├── waiter-service/
│   └── kitchen-service/
├── frontend_app/
├── postman/
├── diagrams/                    # .mmd + .png skice arhitekture
├── architecture.png             # glavna skica (kopija iz diagrams/)
└── ARCHITECTURE.md
```

## Arhitektura (skice)

![Pregled arhitekture](diagrams/01-architecture-overview.png)

Detalji i ostali dijagrami (sync/async, jelovnik, otpornost): **`diagrams/`** i **`ARCHITECTURE.md`**.

## Predaja

- Arhitektura: `ARCHITECTURE.md`, folder `diagrams/`, `architecture.png`
- Postman: javni workspace link u odjeljku [Javni radni prostor](#postman-http--grpc)
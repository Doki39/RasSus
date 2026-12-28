# RS2 — arhitektura (RasSus)

## Servisi

| Servis | Port (HTTP) | Baza PostgreSQL | Uloga |
|--------|-------------|-----------------|--------|
| management-service | 3001 | `management` | Jelovnik, izvještaji, gRPC validacija |
| waiter-service | 3002 | `waiter` | Narudžbe, cache jelovnika |
| kitchen-service | 3003 | `kitchen` | Ticketi / status pripreme |
| gateway (nginx) | 8080 | — | `/api/management`, `/api/waiter`, `/api/kitchen` |
| frontend | 5173 | — | React (konobar / kuhinja / management) |

gRPC: management `50051` — `MenuService` (`proto/menu.proto`).

## Način komunikacije

Izvor istine: **management** baza, tablica `postavke`, ključ `komunikacija` (`sync` | `async`).

- Promjena: `PUT /api/management/postavke/komunikacija` ili frontend (Sinkrono / Asinkrono).
- Waiter i kitchen povremeno čitaju tu postavku preko HTTP-a; env `COMMUNICATION_MODE` u Dockeru je fallback.

## Sinkrona komunikacija (`sync`)

1. Konobar `POST /narudzbe` (jedan zahtjev, polje `stavke[]`) → gRPC `ValidateItems` (management), fallback na lokalni cache.
2. Spremi narudžbu u `waiter` bazu.
3. HTTP `POST` na kitchen `/internal/tickets` — **jedan ticket po narudžbi** (sve stavke u JSON polju).
4. HTTP `POST` na management `/internal/narudzba-zapis` (ne blokira ako management padne).

## Asinkrona komunikacija (`async`)

RabbitMQ exchange: `rassus.events` (topic).

| Routing key | Publisher | Consumer |
|-------------|-----------|----------|
| `order.created` | waiter | kitchen, management |
| `menu.updated` | management | waiter (cache) |

## Otpornost (pad servisa)

- **Management padne:** konobari validiraju iz cachea; kuhinja i dalje mijenja tickete.
- **Kuhinja padne:** narudžba se sprema kod konobara (sync: poruka u odgovoru; async: event čeka u brokeru).
- **Konobari padnu:** management i kuhinja rade na svojim podacima.

## Dijagrami

Glavni pregled:

![Pregled arhitekture](diagrams/01-architecture-overview.png)

Svi izvori i dodatne skice (sync/async narudžba, jelovnik, otpornost):

| Skica | Izvor | PNG |
|-------|-------|-----|
| Pregled komponenti | `diagrams/01-architecture-overview.mmd` | `diagrams/01-architecture-overview.png` |
| Narudžba sync | `diagrams/02-order-flow-sync.mmd` | `diagrams/02-order-flow-sync.png` |
| Narudžba async | `diagrams/03-order-flow-async.mmd` | `diagrams/03-order-flow-async.png` |
| Sync jelovnika | `diagrams/04-menu-sync.mmd` | `diagrams/04-menu-sync.png` |
| Pad servisa | `diagrams/05-failure-isolation.mmd` | `diagrams/05-failure-isolation.png` |

Uređivanje i export: vidi `diagrams/README.md`. Kopija glavne slike za predaju: `architecture.png` u korijenu `RS2/`.
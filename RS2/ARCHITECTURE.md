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

## Dijagram

```mermaid
flowchart TB
  FE[React frontend] --> NGX[nginx :8080]
  NGX --> M[management]
  NGX --> W[waiter]
  NGX --> K[kitchen]
  M --> DBM[(postgres management)]
  W --> DBW[(postgres waiter)]
  K --> DBK[(postgres kitchen)]
  W -. sync gRPC .-> M
  W -. sync HTTP .-> K
  W -. async .-> Q[(RabbitMQ)]
  Q -.-> K
  Q -.-> M
  M -. menu.updated .-> Q
  Q -.-> W
```

Skicu možeš prebaciti u [diagrams.net](https://app.diagrams.net) i spremiti kao `architecture.png`.
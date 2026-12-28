# RS2 — Restoran RasSus (mikroservisi)

Upgrade RS1: **management**, **konobari (waiter)**, **kuhinja (kitchen)**, nginx gateway, PostgreSQL po servisu, **sync** i **async** način rada.

## Preduvjeti

- Docker Desktop
- (opcionalno) Make — na Windowsu možeš koristiti naredbe u nastavku bez Makea

## Pokretanje

### Sinkrono (HTTP + gRPC)

```bash
cd RS2
docker compose --env-file .env.sync up -d --build
```

Ili: `make up-sync`

### Asinkrono (RabbitMQ)

```bash
cd RS2
docker compose --env-file .env.async up -d --build
```

Ili: `make up-async`

### Zaustavi

```bash
docker compose down
```

## URL-ovi

| Resurs | URL |
|--------|-----|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:8080/api |
| Management health | http://localhost:8080/api/management/health |
| Waiter health | http://localhost:8080/api/waiter/health |
| Kitchen health | http://localhost:8080/api/kitchen/health |
| RabbitMQ management UI | http://localhost:15672 (guest / guest) |
| gRPC (Postman) | `localhost:50051` — vidi ispod |

## Postman

1. Import: `postman/RasSus-RS2.postman_collection.json`
2. Import environment: `postman/RasSus-RS2.postman_environment.json`
3. **Javni workspace:** u Postmanu kreiraj workspace, importaj kolekciju, u README predaje zalijepi **Share link**.
4. **gRPC:** Postman → New gRPC → import `proto/menu.proto` → server `localhost:50051`  
   Za gRPC s hosta dodaj u `docker-compose.yml` pod `management-service`:

   ```yaml
   ports:
     - "50051:50051"
   ```

   (dodano može biti samo za lokalni dev / demo.)

## Demonstracija pada servisa

```bash
docker compose stop management-service
```

Konobar i dalje može slati narudžbe (cache). Pokreni ponovo: `docker compose start management-service`.

```bash
docker compose stop kitchen-service
```

Nova narudžba se sprema kod konobara; u sync modu odgovor sadrži `kuhinja.ok: false`.

## Struktura

```text
RS2/
├── docker-compose.yml
├── Makefile
├── nginx/
├── proto/menu.proto
├── services/{management,waiter,kitchen}-service/
├── frontend_app/
├── postman/
└── ARCHITECTURE.md
```

## Rok / zadaća

Vidi `ARCHITECTURE.md` za sync vs async i skicu. Dodaj `architecture.png` iz diagrams.net za predaju.
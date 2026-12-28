# Dijagrami — RasSus RS2

Skice arhitekture za predaju. Izvor: **Mermaid** (`.mmd`); po želji export u PNG ili uređivanje u [diagrams.net](https://app.diagrams.net).

## Datoteke

| Datoteka | Sadržaj |
|----------|---------|
| `01-architecture-overview.mmd` | Komponente: frontend, gateway, 3 servisa, 3 baze, RabbitMQ, gRPC |
| `02-order-flow-sync.mmd` | Sekvenca narudžbe — **sync** |
| `03-order-flow-async.mmd` | Sekvenca narudžbe — **async** |
| `04-menu-sync.mmd` | Ažuriranje jelovnika → konobar |
| `05-failure-isolation.mmd` | Pad management / kitchen |

Ako postoje `*.png` u ovom folderu, generirani su iz `.mmd` (vidi ispod).

## Pregled u VS Code / GitHubu

- GitHub renderira Mermaid u markdownu — vidi `../ARCHITECTURE.md`.
- VS Code: ekstenzija *Mermaid* ili preview.

## Export PNG (predaja kao slika)

### Mermaid CLI (preporuka)

```powershell
cd RS2/diagrams
npx -y @mermaid-js/mermaid-cli -i 01-architecture-overview.mmd -o 01-architecture-overview.png
npx -y @mermaid-js/mermaid-cli -i 02-order-flow-sync.mmd -o 02-order-flow-sync.png
npx -y @mermaid-js/mermaid-cli -i 03-order-flow-async.mmd -o 03-order-flow-async.png
npx -y @mermaid-js/mermaid-cli -i 04-menu-sync.mmd -o 04-menu-sync.png
npx -y @mermaid-js/mermaid-cli -i 05-failure-isolation.mmd -o 05-failure-isolation.png
```

Glavna skica za README: **`01-architecture-overview.png`** (možeš je kopirati kao `../architecture.png`).

### diagrams.net

1. [app.diagrams.net](https://app.diagrams.net) → **Arrange** → **Insert** → **Advanced** → **Mermaid** (ili ručno nacrtaj prema `.mmd`).
2. **File → Export as → PNG**.

## Za predaju

U `README.md` koristi npr.:

```markdown
![Pregled arhitekture](diagrams/01-architecture-overview.png)
```

Tekstualni opis ostaje u `ARCHITECTURE.md`.
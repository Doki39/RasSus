COMPOSE=docker compose

.PHONY: help up up-sync up-async down build logs restart ps

help:
	@echo "RasSus RS2 — mikroservisi"
	@echo ""
	@echo "  make up         Pokreni cijeli stack (sync je zadano u bazi + env)"
	@echo "  make up-sync    Pokreni s COMMUNICATION_MODE=sync (.env.sync)"
	@echo "  make up-async   Pokreni s COMMUNICATION_MODE=async (.env.async)"
	@echo "  make down       Zaustavi i ukloni containere"
	@echo "  make build      Samo build slika"
	@echo "  make logs       Logovi (management, waiter, kitchen, gateway)"
	@echo "  make restart    Restart tri backend servisa"
	@echo "  make ps         Status containera"
	@echo ""
	@echo "Windows bez Make-a: vidi RS2/README.md (iste docker compose naredbe)."

up:
	$(COMPOSE) up -d --build

up-sync:
	$(COMPOSE) --env-file .env.sync up -d --build

up-async:
	$(COMPOSE) --env-file .env.async up -d --build

down:
	$(COMPOSE) down

build:
	$(COMPOSE) build

logs:
	$(COMPOSE) logs -f management-service waiter-service kitchen-service gateway

restart:
	$(COMPOSE) restart management-service waiter-service kitchen-service

ps:
	$(COMPOSE) ps
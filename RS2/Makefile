COMPOSE=docker compose

.PHONY: up-sync up-async down logs build restart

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
# reconcile-ledger-platform

Monorepo de conciliación financiera y auditoría inmutable construido con **Next.js 16**, **NestJS**, **.NET 11 (`matcher-worker`)**, **PostgreSQL 18** y **Redis 7**.

## Arquitectura y puertos

- **PostgreSQL 18** (`reconcile_pg`): `127.0.0.1:5433`
- **Redis 7** (`reconcile_redis`): `127.0.0.1:6379`
- **API NestJS** (`apps/api`): `http://127.0.0.1:3001`
- **Frontend Next.js** (`apps/web`): `http://localhost:3000`
- **Worker .NET 11** (`services/matcher-worker`): proceso de conciliación contra PostgreSQL

## Estructura

- `apps/api`: módulos de `batches`, `ledger-entries`, `reconciliation-matches`, `audit-logs` y `health`.
- `apps/web`: workbench con filtros persistentes en URL, totales por moneda (`CLP` / `USD`), auditoría vinculada y drawer para resolver discrepancias (`PATCH /reconciliation-matches/:id/resolve`).
- `services/matcher-worker`: evaluación de entradas pendientes hacia `MATCHED` o `DISCREPANCY`.

## Arranque local

```powershell
# 1. Infraestructura
docker compose up -d

# 2. API
cd apps/api
npx tsc
node --env-file=.env .\dist\main.js

# 3. Frontend
cd apps/web
npm run dev

# 4. Worker
cd services/matcher-worker
dotnet run
Flujo E2E
Crear lote (+ Nuevo lote) y registrar movimiento (+ Movimiento).

Ejecutar matcher-worker para generar MATCHED o DISCREPANCY.

Abrir el registro en el drawer lateral, revisar la auditoría vinculada y, si corresponde, marcar como RESOLVED con nota.

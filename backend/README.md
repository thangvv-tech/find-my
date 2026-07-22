# FindMy — Backend

NestJS REST API service with TypeORM (PostgreSQL), Valkey (BullMQ), and Fastify.

## Environment variables

Copy `.env.example` to `.env`:

```env
PORT=5000

POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=findmy
POSTGRES_PASSWORD=password
POSTGRES_DB=findmy_db

VALKEY_HOST=localhost
VALKEY_PORT=6379

ANISETTE_URL=http://localhost:6969

JWT_SECRET=<64 random chars>
JWT_EXPIRES_IN=7d

BACKEND_INTERNAL_SECRET=<64 random chars>
```

## Run locally

Requires the `libs/find-my.js` library to be built first:

```bash
cd ../libs/find-my.js
npm install && npm run build
```

Then in this directory:

```bash
npm install
npm run start:dev
```

Spin up infrastructure dependencies (PostgreSQL + Valkey + Anisette):

```bash
# From repo root
docker compose up -d postgres valkey anisette
```

## Run with Docker

Build from the **repo root** (the Dockerfile needs access to `libs/find-my.js`):

```bash
# Build from repo root (Dockerfile context is .)
docker build -t find-my-backend -f backend/Dockerfile .

docker run --env-file backend/.env -p 5000:5000 find-my-backend
```

For a full-stack deployment use the root `docker compose up -d`.

## API overview

| Prefix | Description |
|---|---|
| `/auth` | OAuth callback, JWT issue/refresh |
| `/users` | Current user profile |
| `/devices` | Device + key CRUD |
| `/location` | Location history, sync triggers |
| `/accounts` | Apple account management |

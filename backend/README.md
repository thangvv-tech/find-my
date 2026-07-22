# Find My Backend

Backend service for Find My system built with NestJS, TypeORM (PostgreSQL), and Valkey (Redis).

## Environment Variables

Copy `.env.example` to `.env` and configure your settings:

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
```

## Running with Docker (Recommended)

To run the backend along with its database and Redis dependencies, go to the **root** folder of this repository (where `backend` and `find-my.js` are located) and run:

```bash
docker build -t find-my-backend -f backend/Dockerfile .
docker run --env-file backend/.env -p 5000:5000 find-my-backend
```

_Note: You still need PostgreSQL and Valkey running (you can use `docker-compose up -d` in this directory to spin them up)._

## Running Locally

1. Build the local dependency first:
   ```bash
   cd ../find-my.js
   npm install && npm run build
   ```
2. In this backend folder:
   ```bash
   npm install
   npm run start:dev
   ```

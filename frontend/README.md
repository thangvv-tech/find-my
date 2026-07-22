# FindMy — Frontend

Next.js 15 / React 19 dashboard for the FindMy self-hosted tracker.

## Features

- MapLibre GL map with Catmull-Rom path smoothing and inverse-variance location fusion
- In-browser firmware flash via WebUSB / WebSerial (esptool.js + nrfdfu)
- Multi-user OAuth (Google, GitHub) via NextAuth.js v5
- PWA-ready, dark mode, responsive

## Environment variables

Copy `.env.example` to `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXTAUTH_SECRET=<64 random chars>
NEXTAUTH_URL=http://localhost:3000

# At least one OAuth provider required
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

BACKEND_INTERNAL_SECRET=<same value as backend>
```

> If no OAuth provider is configured, the login page shows a warning instead of provider buttons.

## Run locally

```bash
npm install
npm run dev
```

## Run with Docker

`NEXT_PUBLIC_API_URL` is baked into the client bundle at build time:

```bash
docker build \
  --build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com \
  -t find-my-frontend .

docker run --env-file .env.local -p 3000:3000 find-my-frontend
```

For a full-stack deployment use the root `docker compose up -d`.

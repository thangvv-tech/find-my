# Find My Frontend

Next.js frontend for the Find My system.

## Environment Variables

Copy `.env.example` to `.env.local` and configure your settings:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

## Running with Docker

Since Next.js bakes `NEXT_PUBLIC_` variables into the client-side code at build time, you should provide the API URL during the build if you are using a custom domain. For server-side dynamic features, you can pass it at runtime.

To build and run:

```bash
cd frontend
docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:5000 -t find-my-frontend .
docker run --env-file .env.local -p 3000:3000 find-my-frontend
```

## Running Locally

```bash
npm install
npm run dev
```

# Context: repo root (.)
# Docker reads backend/Dockerfile.dockerignore for this Dockerfile
FROM node:20-alpine AS builder
WORKDIR /app

# Build find-my.js (from libs/)
WORKDIR /app/libs/find-my.js
COPY libs/find-my.js/package*.json .
RUN npm install
COPY libs/find-my.js/ .
RUN npm run build

# Build backend (file: dep points to ../libs/find-my.js)
WORKDIR /app/backend
COPY backend/package*.json .
RUN npm install
COPY backend/ .
RUN npm run build

# Production
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/libs/find-my.js/package*.json libs/find-my.js/
COPY --from=builder /app/libs/find-my.js/dist libs/find-my.js/dist
WORKDIR /app/libs/find-my.js
RUN npm install --omit=dev

COPY --from=builder /app/backend/package*.json /app/backend/
COPY --from=builder /app/backend/dist /app/backend/dist
WORKDIR /app/backend
RUN npm install --omit=dev

EXPOSE 5000
CMD ["node", "dist/main.js"]

# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /app

# Lấy find-my.js từ additional context
COPY --from=findmyjs . ./find-my.js
RUN cd find-my.js && npm install && npm run build

# Copy backend (do context hiện tại là thư mục backend, nên mình copy '.' vào /app/find-my/backend)
COPY . ./find-my/backend
RUN cd find-my/backend && npm install && npm run build

# Stage 2: Production
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Setup find-my.js
COPY --from=builder /app/find-my.js/package*.json ./find-my.js/
COPY --from=builder /app/find-my.js/dist ./find-my.js/dist
RUN cd find-my.js && npm install --omit=dev

# Setup backend
COPY --from=builder /app/find-my/backend/package*.json ./find-my/backend/
COPY --from=builder /app/find-my/backend/dist ./find-my/backend/dist
RUN cd find-my/backend && npm install --omit=dev

WORKDIR /app/find-my/backend
EXPOSE 5000
CMD ["node", "dist/main.js"]

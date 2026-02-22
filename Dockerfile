# ── Stage 1: Build ────────────────────────────────────────
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json prisma.config.ts ./
COPY prisma/ prisma/
RUN npx prisma generate

COPY src/ src/
RUN npm run build

# ── Stage 2: Production ──────────────────────────────────
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist/ dist/
COPY --from=build /app/src/generated/ src/generated/
COPY --from=build /app/node_modules/.prisma/ node_modules/.prisma/
COPY prisma/ prisma/
COPY public/ public/
COPY reference/ reference/

EXPOSE 3000

CMD ["node", "dist/server.js"]

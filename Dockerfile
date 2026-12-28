# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
RUN apk add --no-cache python3 make g++ tesseract-ocr tesseract-ocr-data-lang
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-lang
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prysm.sqlite ./prysm.sqlite 2>/dev/null || true

EXPOSE 3000
ENV HOSTNAME="0.0.0.0"
CMD ["npm", "start"]

FROM node:22-bookworm-slim

WORKDIR /app

COPY docker/package.json docker/package-lock.json ./
RUN npm ci --omit=dev

COPY bot/lib ./bot/lib
COPY scripts ./scripts

RUN mkdir -p /data && chown -R node:node /app /data

ENV NODE_ENV=production
ENV PORT=8080
ENV MODE=poll
ENV STATE_PATH=/data/kv.json

EXPOSE 8080
VOLUME ["/data"]

USER node
CMD ["./node_modules/.bin/tsx", "scripts/telegram-poller.ts"]

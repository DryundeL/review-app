FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Runtime deps: fail on high. Build-only tooling processes only our sources, so
# it fails on critical; high there is tracked manually (picomatch ReDoS has no fix).
RUN npm ci --ignore-scripts \
  && npm audit --omit=dev --audit-level=high \
  && npm audit --audit-level=critical
COPY . .
ENV VITE_API_BASE_URL=/api
ENV VITE_TELEGRAM_BOT_URL=https://t.me/rate_review_hub_bot
RUN npm run lint && npm test && npm run build && npm run test:ssr

# Production node_modules in a stage that depends only on the lockfile: with the
# inline cache from the previous image (CI --cache-from) an unchanged lockfile
# reuses the exact same layer blob, so the server keeps the unpacked layer and
# pulls only the app layers. A fresh build is not enough: BuildKit may write
# the same files in a different tar order, which changes the layer digest.
# Fixed mtimes keep the content hash stable; dist mtimes back ETag/Last-Modified.
FROM node:22-alpine AS runtime-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  && rm -rf node_modules/.package-lock.json node_modules/.cache \
  && mkdir /deps && mv node_modules /deps/ \
  && find /deps -exec touch -h -d @0 {} +

FROM node:22-alpine
LABEL org.opencontainers.image.source=https://github.com/DryundeL/review-app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
COPY --from=runtime-deps /deps /app
WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server/index.mjs"]

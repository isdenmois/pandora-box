# install node_modules
FROM oven/bun:1.4 AS modules
WORKDIR /app
# `bunfig.toml` carries `linker = "hoisted"`, which the root `vite.config.ts` relies on.
COPY package.json bun.lock bunfig.toml ./
COPY client/package.json client/
COPY server/package.json server/

# Only the server workspace, production deps only. `drizzle-orm` peers on `typescript` and
# `bun-types`, and `bun build` inlines every dependency, so `--omit=peer` drops 35 MB the image
# never uses.
RUN --mount=type=cache,target=/root/.bun/install/cache \
  bun install --frozen-lockfile --filter ./server --production --omit=peer

# build the files
FROM oven/bun:1.4 AS builder
WORKDIR /app
COPY --from=modules /app/node_modules node_modules/
COPY . .
# The CLI is a second entry point; it runs on the same code and ships as one self-contained file.
RUN bun run server:build && bun build server/scripts/backfill-ids.ts --target bun --outdir ./build

# run the app
FROM oven/bun:1.4
WORKDIR /app

ENV PORT=3000
ENV NODE_ENV=production
EXPOSE $PORT
# `index.js` serves; `backfill-ids.js` is the one-off id migration (`docker compose run --rm api ...`).
COPY --from=builder /app/build build
COPY --from=builder /app/drizzle drizzle
CMD ["bun", "build/index.js"]

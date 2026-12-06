# install node_modules
FROM oven/bun:1.4 AS modules
WORKDIR /app
COPY package.json .
COPY bun.lock .

# Mount Bun's cache directory
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile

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

# syntax=docker/dockerfile:1.7
# SunRey Testnet-2 service: validators, open-data pipeline and read API (ADR-0060). Test network only.
# Image pins: packages/sunrey-chain/supply-chain/image-pins.json
ARG RUST_IMAGE=docker.io/library/rust:1.88-bookworm
ARG NODE_IMAGE=docker.io/library/node:22-bookworm-slim
FROM ${RUST_IMAGE} AS build
WORKDIR /src
COPY packages/sunrey-chain/node /src/node
COPY packages/sunrey-chain/rust /src/rust
COPY packages/sunrey-chain/schemas /src/schemas
WORKDIR /src/node
RUN cargo build --release --locked --bin sunrey-validator-node --bin sunrey-testnet-ops

FROM ${NODE_IMAGE}
WORKDIR /app
RUN apt-get update \
  && apt-get install --no-install-recommends --yes ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --uid 65532 --no-create-home --shell /usr/sbin/nologin sunrey
COPY package.json package-lock.json ./
COPY packages ./packages
COPY services ./services
COPY apps ./apps
COPY tools ./tools
COPY config ./config
RUN npm ci --ignore-scripts --omit=dev
COPY --from=build /src/node/target/release/sunrey-validator-node /src/node/target/release/sunrey-testnet-ops /usr/local/bin/
COPY deploy/render/testnet/start.sh /usr/local/bin/testnet-service-start
RUN chmod 0755 /usr/local/bin/testnet-service-start
ENV ENVIRONMENT=simulation
ENV PRODUCTION_AUTHORIZED=false
LABEL org.opencontainers.image.title="sunrey-testnet-service" \
      sunrey.network="net_sunrey_testnet_2" \
      sunrey.environment="testnet"
EXPOSE 10000
# Render mounts disks as root, so the container starts as root only to hand the disk to the
# service user. start.sh drops all privileges and main.ts refuses to run as root.
ENTRYPOINT ["/usr/local/bin/testnet-service-start"]

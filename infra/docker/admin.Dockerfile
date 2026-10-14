FROM node:20-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web-admin/package.json apps/web-admin/
COPY apps/mobile/package.json apps/mobile/
COPY apps/mobile_flutter/package.json apps/mobile_flutter/
RUN npm ci --workspace=@clini_voice_ai/shared --workspace=@clini_voice_ai/web-admin --include-workspace-root

COPY packages/shared packages/shared
COPY apps/web-admin apps/web-admin

# Next.js bakes rewrites in at build time, so the API address must be known here.
ARG API_PROXY_TARGET=http://api:4000
ENV API_PROXY_TARGET=${API_PROXY_TARGET} \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build:shared && npm run build:admin


FROM node:20-bookworm-slim
WORKDIR /app

ARG API_PROXY_TARGET=http://api:4000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    API_PROXY_TARGET=${API_PROXY_TARGET}

COPY --from=build /app /app

EXPOSE 3000
WORKDIR /app/apps/web-admin
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]

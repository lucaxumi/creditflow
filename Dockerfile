# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS dependencies
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
ENV CHECKPOINT_DISABLE=1
RUN npm ci --ignore-scripts --no-audit

FROM dependencies AS build
COPY apps/api apps/api
COPY apps/web apps/web
RUN npm run prisma:generate && npm run prisma:validate -w @creditflow/api && npm run build

FROM build AS migrate
USER node
CMD ["npm", "run", "db:migrate", "-w", "@creditflow/api"]

FROM build AS production-deps
RUN npm prune --omit=dev --ignore-scripts --no-audit

FROM base AS api
ENV NODE_ENV=production
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]

FROM nginx:1.28-alpine AS web
COPY infrastructure/docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
ENTRYPOINT ["nginx", "-g", "daemon off;"]

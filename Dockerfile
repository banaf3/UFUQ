FROM node:22.16.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json tsconfig*.json ./
COPY apps apps
COPY packages packages
COPY tools/catalogue tools/catalogue
COPY scripts/check-web-bundle.mjs scripts/check-web-bundle.mjs
RUN npm ci && npm run build && npm prune --omit=dev

FROM node:22.16.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    UFUQ_HOST=0.0.0.0 \
    UFUQ_WEB_DIR=/app/apps/web/dist \
    UFUQ_SECURE_COOKIES=1 \
    PORT=8080
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages packages
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/package.json apps/api/package.json
COPY --from=build /app/apps/web/dist apps/web/dist
COPY data/generated data/generated
USER node
EXPOSE 8080
CMD ["node", "apps/api/dist/server.js"]

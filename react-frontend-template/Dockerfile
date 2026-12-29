FROM node:24-alpine AS sources
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=dev
COPY tsconfig.json tsconfig.build.json vite.config.ts index.html startup.json ./
COPY scripts/check-bundle-budget.mjs scripts/bundle-budget.mjs scripts/
COPY src/ src/
COPY public/ public/

FROM sources AS development
COPY runtime-config/runtime-config.local.json runtime-config/
RUN mkdir -p node_modules/.vite node_modules/.vite-temp && chown -R 10001:10001 node_modules/.vite node_modules/.vite-temp
COPY scripts/check-dev.mjs scripts/
ENV HOME=/tmp APP_ENV=local SERVER_HOST=0.0.0.0 SERVER_PORT=15010
USER 10001:10001
EXPOSE 15010
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --retries=3 \
    CMD node scripts/check-dev.mjs --health
CMD ["node", "node_modules/vite/bin/vite.js", "--strictPort"]

FROM sources AS build
COPY runtime-config/runtime-config.production.json runtime-config/
ARG PUBLIC_PATH
RUN if [ -z "$PUBLIC_PATH" ]; then unset PUBLIC_PATH; fi && \
    APP_ENV=production npm run build && rm -rf dist/.vite

FROM nginx:stable-alpine
RUN apk add --no-cache jq && mkdir -p /app/.runtime && chown nginx /app/.runtime
WORKDIR /app
COPY --from=build /app/startup.json ./
COPY --from=build /app/dist dist/
COPY deploy/nginx/site.conf.template deploy/nginx/start.sh deploy/nginx/
ENV APP_ENV=production
USER nginx
EXPOSE 15010
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s --retries=3 \
    CMD wget -q -O - "http://127.0.0.1:$(cat .runtime/nginx/port)$(cat dist/PUBLIC_PATH)runtime-config.json" | jq -e '.app.env == "production" and .permissions.localDefaults == []' >/dev/null || exit 1
ENTRYPOINT ["/bin/sh", "/app/deploy/nginx/start.sh"]
CMD ["run"]

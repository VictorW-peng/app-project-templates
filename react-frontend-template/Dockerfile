FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=dev
COPY tsconfig.json tsconfig.build.json vite.config.ts index.html .env.production ./
COPY scripts/check-bundle-budget.mjs scripts/bundle-budget.mjs scripts/
COPY runtime-config/runtime-config.production.json runtime-config/
COPY src/ src/
COPY public/ public/
ARG PUBLIC_PATH
RUN if [ -z "$PUBLIC_PATH" ]; then unset PUBLIC_PATH; fi && \
    APP_ENV=production npm run build && rm -rf dist/.vite

FROM nginx:stable-alpine
RUN apk add --no-cache jq && mkdir -p /app/.runtime && chown nginx /app/.runtime
WORKDIR /app
COPY --from=build /app/dist dist/
COPY deploy/nginx/site.conf.template deploy/nginx/start.sh deploy/nginx/
ENV APP_ENV=production FRONTEND_HOST=0.0.0.0 FRONTEND_PORT=15010
USER nginx
EXPOSE 15010
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s --retries=3 \
    CMD wget -q -O - "http://127.0.0.1:${FRONTEND_PORT}$(cat dist/PUBLIC_PATH)runtime-config.json" | jq -e '.app.env == "production" and .permissions.localDefaults == []' >/dev/null || exit 1
ENTRYPOINT ["/bin/sh", "/app/deploy/nginx/start.sh"]
CMD ["run"]

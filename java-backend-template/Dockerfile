FROM maven:3.9.16-eclipse-temurin-17 AS maven
FROM eclipse-temurin:17.0.20_8-jdk-noble AS builder
COPY --from=maven /usr/share/maven /usr/share/maven
ENV PATH="/usr/share/maven/bin:${PATH}"
WORKDIR /build
RUN command -v flock
COPY .mvn/maven-settings.xml .mvn/
COPY pom.xml ./
COPY scripts/linux/toolchain.sh scripts/linux/
SHELL ["/bin/bash", "-euo", "pipefail", "-c"]
COPY app-common/pom.xml app-common/
COPY app-core/pom.xml app-core/
COPY app-system/pom.xml app-system/
COPY app-business/pom.xml app-business/
COPY app-server/pom.xml app-server/
RUN ROOT=$PWD; RUNTIME=$PWD/.runtime; mkdir "$RUNTIME"; source scripts/linux/toolchain.sh; resolve_dependencies
COPY app-common/src/main/ app-common/src/main/
COPY app-core/src/main/ app-core/src/main/
COPY app-system/src/main/ app-system/src/main/
COPY app-business/src/main/ app-business/src/main/
COPY app-server/src/main/ app-server/src/main/
RUN ROOT=$PWD; RUNTIME=$PWD/.runtime; source scripts/linux/toolchain.sh; compile_jar

FROM eclipse-temurin:17.0.20_8-jre-noble AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY scripts/linux/runtime.sh ./
RUN mkdir -p data .runtime/logs && chown -R 10001:10001 data .runtime
COPY --from=builder /build/app-server/target/java-backend-template.jar ./app.jar
COPY startup.json ./
ENV APP_CONTAINER=1 SERVER_HOST=0.0.0.0 SERVER_PORT=15011 APP_UPLOAD_DIR=/app/data
USER 10001:10001
EXPOSE 15011
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS --noproxy '*' --max-time 4 http://127.0.0.1:15011/api/actuator/health/readiness >/dev/null || exit 1
ENTRYPOINT ["bash", "/app/container.sh"]

FROM base AS development
ENV APP_ENV=local
COPY deploy/development/container.sh ./container.sh

FROM base AS runtime
ENV APP_ENV=production
COPY scripts/linux/container.sh ./

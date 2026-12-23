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
COPY platform-common/pom.xml platform-common/
COPY platform-core/pom.xml platform-core/
COPY platform-system/pom.xml platform-system/
COPY platform-business/pom.xml platform-business/
COPY platform-server/pom.xml platform-server/
RUN ROOT=$PWD; RUNTIME=$PWD/.runtime; mkdir "$RUNTIME"; source scripts/linux/toolchain.sh; resolve_dependencies
COPY platform-common/src/main/ platform-common/src/main/
COPY platform-core/src/main/ platform-core/src/main/
COPY platform-system/src/main/ platform-system/src/main/
COPY platform-business/src/main/ platform-business/src/main/
COPY platform-server/src/main/ platform-server/src/main/
RUN ROOT=$PWD; RUNTIME=$PWD/.runtime; source scripts/linux/toolchain.sh; compile_jar

FROM eclipse-temurin:17.0.20_8-jre-noble AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY scripts/linux/runtime.sh scripts/linux/container.sh ./
RUN mkdir -p data .runtime/logs && chown -R 10001:10001 data .runtime
COPY --from=builder /build/platform-server/target/java-backend-template.jar ./app.jar
ENV APP_ENV=production SERVER_ADDRESS=0.0.0.0 SERVER_PORT=15011 APP_UPLOAD_DIR=/app/data
USER 10001:10001
EXPOSE 15011
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS --noproxy '*' --max-time 4 http://127.0.0.1:15011/api/actuator/health/readiness >/dev/null || exit 1
ENTRYPOINT ["bash", "/app/container.sh"]

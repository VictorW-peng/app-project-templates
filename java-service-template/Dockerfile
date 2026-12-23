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
RUN ROOT=$PWD; source scripts/linux/toolchain.sh; check_toolchain; "${MAVEN[@]}" dependency:go-offline
COPY src/main/ src/main/
RUN ROOT=$PWD; source scripts/linux/toolchain.sh; check_toolchain; "${MAVEN[@]}" -Dmaven.test.skip=true package

FROM eclipse-temurin:17.0.20_8-jre-noble AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY scripts/linux/runtime.sh scripts/linux/container.sh ./
COPY --from=builder /build/target/java-service-template.jar ./app.jar
ENV SERVICE_ENV=production SERVICE_HOST=0.0.0.0 SERVICE_PORT=15013
USER 10001:10001
EXPOSE 15013
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=3 \
  CMD curl -fsS --noproxy '*' --max-time 2 http://127.0.0.1:15013/health >/dev/null || exit 1
ENTRYPOINT ["bash", "/app/container.sh"]

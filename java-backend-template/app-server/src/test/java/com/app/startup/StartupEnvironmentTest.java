package com.app.startup;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class StartupEnvironmentTest {
    @Test void ticketMigrationMatchesStartupManifest() throws Exception {
        var framework = Stream.plans().get(0);
        var revisions = DatabaseTarget.JSON.readTree(Files.readString(Path.of("../startup.json")))
                .path("database").path("revisions");
        assertEquals(5, framework.head());
        assertEquals("5", revisions.get(0).path("to").asText());
        assertEquals("4", revisions.get(1).path("from").asText());
        assertEquals("5", revisions.get(1).path("to").asText());
        String table = "sys_xinjing_ticket_jti";
        assertTrue(framework.objects(4).stream().noneMatch(o -> table.equals(o.object_name())));
        assertTrue(framework.objects(5).stream().anyMatch(o -> table.equals(o.object_name())));
        assertEquals("SELECT,INSERT,DELETE", framework.at(5).grants().get(table));
        assertTrue(DatabaseTarget.JSON.readTree(DatabaseTarget.resource("shape.json")).path("framework").has(table));
    }

    @Test void showConnectionEndpointBeforePostgresAddress() {
        var cloud = new DatabaseTarget.Route("db.example.org", 5442, "172.18.0.2", 5432, 1);
        assertEquals("连接入口 db.example.org:5442，PostgreSQL 服务端 172.18.0.2:5432", cloud.display());
        var forwarded = new DatabaseTarget.Route("127.0.0.1", 5442, "127.0.0.1", 5432, 1);
        assertEquals("连接入口 127.0.0.1:5442，PostgreSQL 服务端 127.0.0.1:5432", forwarded.display());
        var direct = new DatabaseTarget.Route("::1", 5432, "::1", 5432, 1);
        assertEquals("连接入口 [::1]:5432", direct.display());
    }

    @Test void earlyInputs(@TempDir Path root) throws Exception {
        Files.copy(Path.of("../startup.json"), root.resolve("startup.json"));
        Files.writeString(root.resolve(".env.local"),
                "DATABASE_HOST=localhost\nDATABASE_PASSWORD=' @:$&?#=${literal} '\nDATABASE_USERNAME=app\nTOKEN_SECRET=fixture\n");
        var process = new HashMap<>(Map.of("APP_CONTAINER", "1"));
        var input = StartupEnvironment.read(root, process);
        assertEquals(" @:$&?#=${literal} ", input.get("DATABASE_PASSWORD"));
        assertTrue(input.get("APP_JDBC_URL").startsWith("jdbc:postgresql://host.docker.internal:5432/"));
        assertFalse(input.get("APP_JDBC_URL").contains("literal"));
        process.put("DATABASE_HOST", "127.0.0.1");
        assertEquals("127.0.0.1", StartupEnvironment.read(root, process).get("DATABASE_HOST"));
        process.remove("DATABASE_HOST");
        process.putAll(Map.of("APP_ENV_FILE",".env.local", "AUTH_WEB_ORIGINS","https://example.invalid","CACHE_TYPE","database"));
        for (String env : new String[]{"test","production"}) {
            process.put("APP_ENV", env);
            assertEquals("localhost", StartupEnvironment.read(root, process).get("DATABASE_HOST"));
        }
        for (var bad : Map.of("DATABASE_HOST", "", "DATABASE_PORT", "1234?user=other",
                "DATABASE_SSL_MODE", "verify-full", "CACHE_TYPE", "redis", "ORACLE_ENABLED", "true",
                "APP_ENV_FILE", "missing", "SPRING_PROFILES_ACTIVE", "test").entrySet()) {
            assertThrows(IllegalArgumentException.class,
                    () -> StartupEnvironment.read(root, Map.of(bad.getKey(),bad.getValue())));
        }
    }
}

package com.app.startup;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.json.JsonMapper;

/** Read a single component's declared inputs before Spring binds any properties. */
public final class StartupEnvironment {
    private static final Set<String> RESERVED = Set.of("APP_ENV", "APP_ENV_FILE", "FIRST_ADMIN_FILE",
        "FIRST_ADMIN_PASSWORD", "DATABASE_MIGRATION_CREDENTIAL_FILE", "DATABASE_URL",
        "DATABASE__URL", "POSTGRESQL_DATABASE_URL");
    private static Map<String, String> values;

    private StartupEnvironment() {}

    public static Map<String, String> read(Path root, Map<String, String> process) throws IOException {
        String env = process.getOrDefault("APP_ENV", "local");
        if (!Set.of("local", "test", "production").contains(env)
                || !env.equals(process.getOrDefault("SPRING_PROFILES_ACTIVE", env))
                || process.containsKey("SPRING_PROFILES_INCLUDE")) {
            throw new IllegalArgumentException("APP_ENV");
        }
        var data = JsonMapper.builder().build().readTree(Files.readString(root.resolve("startup.json")));
        if (data.path("schema_version").asInt() != 2 || !"java-backend".equals(data.path("template").asString())) {
            throw new IllegalArgumentException("startup.json");
        }
        Map<String, String> file = new HashMap<>();
        String external = process.get("APP_ENV_FILE");
        Path path = root.resolve(external == null ? ".env." + env : external);
        if (external != null || (!env.equals("production") && !Files.notExists(path))) {
            if (Files.isSymbolicLink(path) || !Files.isRegularFile(path)) {
                throw new IllegalArgumentException("APP_ENV_FILE");
            }
            file = parse(Files.readString(path, StandardCharsets.UTF_8));
        }
        Map<String, String> result = new HashMap<>();
        result.put("APP_ENV", env);
        for (String section : new String[]{"inputs", "business_inputs"}) {
            for (var input : data.path(section)) {
                String key = input.path("key").asString();
                if (RESERVED.contains(key)) continue;
                String fallback = input.path("defaults").path(env).asString(null);
                String value = process.getOrDefault(key, file.getOrDefault(key, fallback));
                if (value == null) continue;
                if (value.isEmpty() && !input.path("empty_allowed").asBoolean()) {
                    throw new IllegalArgumentException(key);
                }
                if ("DATABASE_HOST".equals(key) && !env.equals("production")
                        && "1".equals(process.get("APP_CONTAINER")) && !process.containsKey(key)
                        && file.containsKey(key) && Set.of("localhost", "127.0.0.1", "::1").contains(value)) {
                    value = "host.docker.internal";
                }
                result.put(key, value);
            }
        }
        if (!result.get("PROJECT_ID").matches("[a-z][a-z0-9]*(-[a-z0-9]+)*")
                || !result.get("SERVER_HOST").matches("[a-zA-Z0-9_.:-]+")
                || !result.get("SERVER_PORT").matches("[1-9][0-9]{0,4}")
                || Integer.parseInt(result.get("SERVER_PORT")) > 65535) {
            throw new IllegalArgumentException("Invalid listener or project");
        }
        result.put("APP_JDBC_URL", jdbc(result));
        for (String key : new String[]{"DATABASE_USERNAME", "DATABASE_PASSWORD", "DATABASE_TARGET_FILE", "TOKEN_SECRET", "AUTH_WEB_ORIGINS"}) {
            required(result, key);
        }
        for (String key : new String[]{"ORACLE_ENABLED", "AGENT_BRIDGE_ENABLED", "PYTHON_SERVICE_ENABLED", "XJ_ENTRY_ENABLED"}) {
            if (!Set.of("true","false").contains(result.get(key))) throw new IllegalArgumentException(key);
        }
        if (!Set.of("auto","validate","disabled").contains(result.get("DATABASE_MIGRATION_MODE"))
                || !Set.of("redis","database").contains(result.get("CACHE_TYPE"))) {
            throw new IllegalArgumentException("Invalid database or cache mode");
        }
        if ("redis".equals(result.get("CACHE_TYPE"))) {
            required(result,"REDIS_HOST");
            required(result,"REDIS_PASSWORD");
            port(result,"REDIS_PORT");
        }
        if ("true".equals(result.get("AGENT_BRIDGE_ENABLED"))) {
            required(result,"AGENT_BRIDGE_APP_ID");
            required(result,"AGENT_BRIDGE_TOKEN");
        }
        if ("true".equals(result.get("ORACLE_ENABLED"))) {
            required(result,"ORACLE_DATABASE_URL");
            required(result,"ORACLE_DATABASE_USERNAME");
            required(result,"ORACLE_DATABASE_PASSWORD");
        }
        if ("true".equals(result.get("PYTHON_SERVICE_ENABLED"))) {
            required(result,"PYTHON_SERVICE_BASE_URL");
            required(result,"PYTHON_SERVICE_INTERNAL_TOKEN");
        }
        return Map.copyOf(result);
    }

    private static String required(Map<String,String> input, String key) {
        String value = input.get(key);
        if (value == null || value.isBlank() || value.contains("REPLACE_WITH_")) throw new IllegalArgumentException(key);
        return value;
    }

    private static int port(Map<String,String> input, String key) {
        String value = required(input,key);
        if (!value.matches("[1-9][0-9]{0,4}") || Integer.parseInt(value) > 65535) throw new IllegalArgumentException(key);
        return Integer.parseInt(value);
    }

    static String jdbc(Map<String,String> input) throws IOException {
        String host = required(input,"DATABASE_HOST");
        String database = required(input,"DATABASE_NAME");
        String mode = required(input,"DATABASE_SSL_MODE");
        if (!"postgresql".equals(input.get("DATABASE_TYPE")) || !host.matches("[a-zA-Z0-9._:-]+")
                || !database.matches("[a-zA-Z0-9_-]+")
                || !Set.of("disable","prefer","require","verify-ca","verify-full").contains(mode)) {
            throw new IllegalArgumentException("Invalid PostgreSQL connection");
        }
        if (host.contains(":")) {
            if (!(java.net.InetAddress.getByName(host) instanceof java.net.Inet6Address)) throw new IllegalArgumentException("DATABASE_HOST");
            host = "["+host+"]";
        }
        String url = "jdbc:postgresql://"+host+":"+port(input,"DATABASE_PORT")+"/"+database+"?sslmode="+mode;
        if (mode.startsWith("verify-")) {
            Path root = Path.of(required(input,"DATABASE_SSL_ROOT_CERT"));
            if (!Files.isRegularFile(root)) throw new IllegalArgumentException("DATABASE_SSL_ROOT_CERT");
            try (var stream = Files.newInputStream(root)) {
                if (java.security.cert.CertificateFactory.getInstance("X.509").generateCertificates(stream).isEmpty())
                    throw new IllegalArgumentException("DATABASE_SSL_ROOT_CERT");
            } catch (java.security.cert.CertificateException e) {
                throw new IllegalArgumentException("DATABASE_SSL_ROOT_CERT");
            }
            url += "&sslrootcert="+java.net.URLEncoder.encode(root.toAbsolutePath().toString(), StandardCharsets.UTF_8);
        }
        return url;
    }

    private static Map<String, String> parse(String text) {
        text = text.replace("\r\n", "\n");
        if (text.startsWith("\ufeff") || text.contains("\r") || text.contains("\0")) {
            throw new IllegalArgumentException("Invalid environment file");
        }
        Map<String, String> parsed = new HashMap<>();
        for (String line : text.split("\n")) {
            line = trim(line);
            if (line.isEmpty() || line.startsWith("#")) continue;
            int split = line.indexOf('=');
            if (split < 1) throw new IllegalArgumentException("Invalid assignment");
            String key = trim(line.substring(0, split));
            String value = trim(line.substring(split + 1));
            if (!key.matches("[A-Z][A-Z0-9_]*") || RESERVED.contains(key) || parsed.containsKey(key)) {
                throw new IllegalArgumentException("Invalid or duplicate key");
            }
            if (value.startsWith("\"") || value.startsWith("'")) {
                if (value.length() < 2 || value.charAt(0) != value.charAt(value.length() - 1)) {
                    throw new IllegalArgumentException("Unmatched quote");
                }
                value = value.substring(1, value.length() - 1);
            }
            parsed.put(key, value);
        }
        return parsed;
    }

    private static String trim(String value) {
        return value.replaceAll("^[ \\t]+|[ \\t]+$", "");
    }

    public static Map<String, String> load() {
        try {
            values = read(Path.of("."), System.getenv());
            return values;
        } catch (Exception e) {
            String key = e.getMessage();
            String reason = key != null && key.matches("[A-Z][A-Z0-9_]+") ? key : "startup.json and selected inputs";
            throw new IllegalStateException("Check " + reason + " in the process or the selected environment file.");
        }
    }

    public static String get(String key) {
        return values == null ? System.getenv(key) : values.get(key);
    }
}

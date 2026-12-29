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
                if (RESERVED.contains(key) || "first_admin".equals(input.path("scope").asString())) continue;
                String fallback = input.path("defaults").path(env).asString(null);
                String value = process.getOrDefault(key, file.getOrDefault(key, fallback));
                if (value == null) continue;
                if (value.isEmpty() && !input.path("empty_allowed").asBoolean()) {
                    throw new IllegalArgumentException(key);
                }
                if ("DATABASE_HOST".equals(key) && env.equals("local")
                        && "1".equals(process.get("APP_CONTAINER")) && !process.containsKey(key)
                        && file.containsKey(key) && Set.of("localhost", "127.0.0.1", "::1").contains(value)) {
                    value = "host.docker.internal";
                }
                result.put(key, value);
            }
        }
        var context = Map.ofEntries(
            Map.entry("environment", env), Map.entry("role", "backend"), Map.entry("session_owner", "backend"),
            Map.entry("target", "production".equals(env) ? "deployment" :
                    "1".equals(process.get("APP_CONTAINER")) ? "compose" : "native"),
            Map.entry("storage", result.getOrDefault("DATABASE_TYPE", "none")),
            Map.entry("cache", result.getOrDefault("CACHE_TYPE", "database")),
            Map.entry("login_mode", result.getOrDefault("AUTH_LOGIN_MODE", "local")),
            Map.entry("bridge", result.getOrDefault("AGENT_BRIDGE_ENABLED", "false")),
            Map.entry("light", "false"), Map.entry("action", "start"),
            Map.entry("migration_mode", result.getOrDefault("DATABASE_MIGRATION_MODE", "validate")),
            Map.entry("first_visit", result.getOrDefault("XJ_FIRST_VISIT", "pending")));
        for (String section : new String[]{"inputs", "business_inputs"}) {
            for (var input : data.path(section)) {
                String key = input.path("key").asString();
                if ("first_admin".equals(input.path("scope").asString()) || result.containsKey(key)) continue;
                String level = input.path("required").asString();
                if (!"blocking".equals(level) && !("production".equals(env) && "deferred".equals(level))) continue;
                boolean active = true;
                for (var condition : input.path("when").properties()) {
                    boolean match = false;
                    for (var option : condition.getValue()) {
                        if (option.asString().equals(context.get(condition.getKey()))) match = true;
                    }
                    if (!match) active = false;
                }
                if (active) throw new IllegalArgumentException(key);
            }
        }
        if (!result.get("PROJECT_ID").matches("[a-z][a-z0-9]*(-[a-z0-9]+)*")
                || !result.get("SERVER_HOST").matches("[a-zA-Z0-9_.:-]+")
                || !result.get("SERVER_PORT").matches("[1-9][0-9]{0,4}")
                || Integer.parseInt(result.get("SERVER_PORT")) > 65535) {
            throw new IllegalArgumentException("Invalid listener or project");
        }
        if (result.containsKey("DATABASE_SSL_ROOT_CERT") && !result.get("DATABASE_SSL_ROOT_CERT").isEmpty())
            result.put("DATABASE_SSL_ROOT_CERT",root.resolve(result.get("DATABASE_SSL_ROOT_CERT")).toAbsolutePath().normalize().toString());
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
        if ("true".equals(result.get("XJ_ENTRY_ENABLED"))) {
            if (!"xinjing".equals(result.get("AUTH_LOGIN_MODE"))) throw new IllegalArgumentException("AUTH_LOGIN_MODE");
            if (!Files.isRegularFile(root.resolve(required(result,"XJ_PUBLIC_KEY_FILE"))))
                throw new IllegalArgumentException("XJ_PUBLIC_KEY_FILE");
            for (String key : new String[]{"XJ_KID","XJ_AUDIENCE","XJ_RESOURCE_CODE"}) required(result,key);
            if (!Set.of("pending","prelinked","base_role").contains(result.get("XJ_FIRST_VISIT")))
                throw new IllegalArgumentException("XJ_FIRST_VISIT");
            if ("base_role".equals(result.get("XJ_FIRST_VISIT"))) required(result,"XJ_BASE_ROLE_KEY");
        }
        for (String key : new String[]{"DATABASE_TARGET_FILE","XJ_PUBLIC_KEY_FILE","APP_UPLOAD_DIR","LOG_FILE"}) {
            if ("APP_UPLOAD_DIR".equals(key) && "production".equals(env)) continue;
            if (result.containsKey(key) && !result.get(key).isEmpty()) result.put(key,root.resolve(result.get(key)).normalize().toString());
        }
        return Map.copyOf(result);
    }

    private static String required(Map<String,String> input, String key) {
        String value = input.get(key);
        if (value == null || value.isBlank() || value.contains("REPLACE_WITH_") || value.contains("placeholder") || value.startsWith("local-development-only-")) throw new IllegalArgumentException(key);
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

    // Only a classes directory identifies a source launch. Packaged JARs use their component cwd.
    static Path componentRoot(Path cwd, Path classes) {
        if (Files.exists(cwd.resolve("startup.json")) || !Files.isDirectory(classes)) return cwd;
        Path candidate = classes;
        for (int depth = 0; candidate != null && depth <= 3; depth++, candidate = candidate.getParent()) {
            if (Files.isRegularFile(candidate.resolve("startup.json"))) return candidate;
        }
        return cwd;
    }

    private static Path componentRoot() throws Exception {
        Path cwd = Path.of(".").toAbsolutePath().normalize();
        var location = StartupEnvironment.class.getProtectionDomain().getCodeSource().getLocation();
        return "file".equals(location.getProtocol()) ? componentRoot(cwd, Path.of(location.toURI())) : cwd;
    }

    public static Map<String, String> load() {
        try {
            values = read(componentRoot(), System.getenv());
            return values;
        } catch (Exception e) {
            String key = e.getMessage();
            String reason = key != null && key.matches("[A-Z][A-Z0-9_]+") ? key : "startup.json and selected inputs";
            throw new IllegalStateException("Check " + reason + " in the process or the selected environment file.");
        }
    }

    public static void checkPaths(Map<String,String> input) {
        var upload = Path.of(input.getOrDefault("APP_UPLOAD_DIR","./.runtime/uploads"));
        if ("production".equals(input.get("APP_ENV")) && (!upload.isAbsolute() || !Files.isDirectory(upload)))
            throw new IllegalArgumentException("APP_UPLOAD_DIR");
        writableParent(upload.toAbsolutePath(), "APP_UPLOAD_DIR");
        String log = input.get("LOG_FILE");
        if (log != null && !log.isEmpty()) {
            Path path = Path.of(log).toAbsolutePath();
            writableParent(path.getParent(), "LOG_FILE");
            if (Files.exists(path) && (!Files.isRegularFile(path) || !Files.isWritable(path)))
                throw new IllegalArgumentException("LOG_FILE");
        }
    }

    private static void writableParent(Path path, String key) {
        while (path != null && Files.notExists(path)) path = path.getParent();
        if (path == null || !Files.isDirectory(path) || !Files.isWritable(path) || !Files.isExecutable(path))
            throw new IllegalArgumentException(key);
    }

    public static String get(String key) {
        return values == null ? System.getenv(key) : values.get(key);
    }
}

package com.example.service.config;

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

    private StartupEnvironment() {}

    public static Map<String, String> read(Path root, Map<String, String> process) throws IOException {
        String env = process.getOrDefault("APP_ENV", "local");
        if (!Set.of("local", "test", "production").contains(env)
                || !env.equals(process.getOrDefault("SPRING_PROFILES_ACTIVE", env))
                || process.containsKey("SPRING_PROFILES_INCLUDE")) {
            throw new IllegalArgumentException("APP_ENV");
        }
        var data = JsonMapper.builder().build().readTree(Files.readString(root.resolve("startup.json")));
        if (data.path("schema_version").asInt() != 2 || !"java-service".equals(data.path("template").asString())) {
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
                result.put(key, value);
            }
        }
        var context = Map.ofEntries(
            Map.entry("environment", env), Map.entry("role", "backend"), Map.entry("session_owner", "none"),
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
        return Map.copyOf(result);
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
        for (int depth = 0; candidate != null && depth <= 2; depth++, candidate = candidate.getParent()) {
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
            return read(componentRoot(), System.getenv());
        } catch (Exception e) {
            String key = e.getMessage();
            String reason = key != null && key.matches("[A-Z][A-Z0-9_]+") ? key : "startup.json and selected inputs";
            throw new IllegalStateException("Check " + reason + " in the process or the selected environment file.");
        }
    }

}

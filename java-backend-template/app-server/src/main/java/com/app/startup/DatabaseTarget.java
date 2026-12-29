package com.app.startup;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Direct PostgreSQL primary only. This path never constructs a routed datasource. */
final class DatabaseTarget
{
    static final ObjectMapper JSON = new ObjectMapper()
        .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
        .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    record Route(String host, int port, String server_addr, int server_port, long database_oid) {}
    record Binding(int format, String project_id, String environment, String instance_id,
                   String database_name, UUID database_id, boolean dedicated, List<String> domains,
                   List<Route> approved_routes) {}
    record DbObject(String schema_name, String kind, String object_name, String parent_name) {}

    final String project = required("PROJECT_ID");
    final String environment = required("APP_ENV");
    final Path file = Path.of(required("DATABASE_TARGET_FILE")).toAbsolutePath().normalize();
    final String url;
    final URI endpoint;
    final Binding binding;
    final String schema;
    final String database;
    final Route route;
    final UUID id;
    final List<DbObject> objects = new ArrayList<>();
    final boolean registered;

    static String required(String key)
    {
        String value = StartupEnvironment.get(key);
        require(value != null && !value.isBlank() && !value.contains("REPLACE_WITH_"), "config");
        return value;
    }

    static void require(boolean ok, String code)
    {
        if (!ok) throw new IllegalStateException(code);
    }

    static String resource(String file) throws IOException
    {
        try (var in = Objects.requireNonNull(DatabaseTarget.class.getResourceAsStream("/db/" + file)))
        {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    static URI endpoint(String url)
    {
        require(url.startsWith("jdbc:postgresql://"), "target");
        URI uri = URI.create(url.substring(5));
        require(uri.getHost() != null && uri.getUserInfo() == null && uri.getFragment() == null
            && uri.getPath().matches("/[^/]+") && (uri.getQuery() == null ||
                uri.getRawQuery().matches("sslmode=(disable|prefer|require|verify-ca|verify-full)(&sslrootcert=[^&]+)?")), "target");
        return uri;
    }

    static Connection connect() throws SQLException
    {
        String url = required("APP_JDBC_URL");
        endpoint(url);
        return DriverManager.getConnection(url, required("DATABASE_USERNAME"), required("DATABASE_PASSWORD"));
    }

    static PreparedStatement query(Connection c, String sql, Object... values) throws SQLException
    {
        PreparedStatement q = c.prepareStatement(sql);
        for (int i = 0; i < values.length; i++) q.setObject(i + 1, values[i]);
        return q;
    }

    static boolean exists(Connection c, String sql, Object... values) throws SQLException
    {
        try (var q = query(c, sql, values); var rows = q.executeQuery()) { return rows.next(); }
    }

    DatabaseTarget(Connection c) throws Exception
    {
        this(c, required("APP_JDBC_URL"));
    }

    DatabaseTarget(Connection c, String url) throws Exception
    {
        this(c,url,false);
    }

    DatabaseTarget(Connection c, String url, boolean beforeGrants) throws Exception
    {
        this.url = url;
        endpoint = endpoint(url);
        require(project.matches("[a-z][a-z0-9]*(-[a-z0-9]+)*")
            && Set.of("local","test","production").contains(environment), "config");
        for (Path p = file; p != null; p = p.getParent()) require(!Files.isSymbolicLink(p), "target");
        binding = Files.exists(file) ? JSON.readValue(file.toFile(), Binding.class) : null;
        try (var q = c.createStatement(); ResultSet row = q.executeQuery("""
            SELECT current_database(),current_schema(),host(inet_server_addr()),inet_server_port(),
                   oid,pg_is_in_recovery() FROM pg_catalog.pg_database WHERE datname=current_database()
            """))
        {
            require(row.next() && !row.getBoolean(6), "target");
            database = row.getString(1);
            schema = row.getString(2);
            require(database.equals(endpoint.getPath().substring(1)) && ((beforeGrants && schema == null)
                || (schema != null && schema.matches("[a-z][a-z0-9_]{0,62}") && !schema.startsWith("pg_")
                && !Set.of("information_schema","project_meta","agentscope","agent_app","light_app").contains(schema))), "target");
            route = new Route(required("DATABASE_HOST"), endpoint.getPort() < 0 ? 5432 : endpoint.getPort(),
                              row.getString(3), row.getInt(4), row.getLong(5));
        }
        if (binding != null)
        {
            require(binding.format == 1 && project.equals(binding.project_id) && environment.equals(binding.environment)
                && database.equals(binding.database_name) && !binding.instance_id.isBlank()
                && binding.domains.equals(List.of("application")) && binding.approved_routes.contains(route), "target");
        }
        try (var q = c.createStatement(); var rows = q.executeQuery(resource("inventory.sql")))
        {
            while (rows.next()) objects.add(new DbObject(rows.getString(1), rows.getString(2),
                                                          rows.getString(3), rows.getString(4)));
        }
        if (!exists(c,"SELECT FROM pg_catalog.pg_namespace WHERE nspname='project_meta'"))
        {
            require(objects.isEmpty() && (binding == null || binding.database_id == null), "target");
            id = null;
            registered = false;
            return;
        }
        var shape = JSON.readTree(resource("shape.json"));
        var metadata = objects.stream().filter(o -> o.schema_name.equals("project_meta")).toList();
        require(metadata.size()==shape.get("metadataObjects").size() && new HashSet<>(metadata).equals(
            Set.of(JSON.treeToValue(shape.get("metadataObjects"), DbObject[].class))),"target");
        checkColumns(c,"project_meta",0);
        require(exists(c,"""
            SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='project_meta' AND c.relname='database_owner' AND c.relkind='r'
              AND c.relowner=n.nspowner
            """), "target");
        try (var q = c.createStatement(); var row = q.executeQuery("SELECT * FROM project_meta.database_owner"))
        {
            require(row.next() && row.getInt("format_version") == 1 && project.equals(row.getString("project_id"))
                && environment.equals(row.getString("environment")) && database.equals(row.getString("database_name")), "target");
            id = row.getObject("database_id", UUID.class);
            require(id != null && (binding == null || (binding.instance_id.equals(row.getString("instance_id"))
                && (binding.database_id == null || id.equals(binding.database_id)))) && !row.next(), "target");
        }
        if (schema == null)
        {
            // The migration login validates the domain. Runtime must resolve it again after USAGE.
            registered = false;
            return;
        }
        require(!exists(c,"""
            SELECT FROM project_meta.managed_domain WHERE domain_id='light_app' OR
            ((schema_name=? OR domain_id='application') AND
            (schema_name<>? OR service_id<>'java-backend' OR domain_id<>'application' OR engine<>'flyway'))
            """,schema,schema), "target");
        registered = exists(c,"SELECT FROM project_meta.managed_domain WHERE schema_name=?", schema);
        var approved = new HashSet<String>();
        approved.add("project_meta");
        try (var q = c.createStatement(); var rows = q.executeQuery("""
            SELECT schema_name FROM project_meta.managed_domain
            UNION SELECT history_schema FROM project_meta.revision_stream
            """))
        {
            while (rows.next()) approved.add(rows.getString(1));
        }
        require(objects.stream().allMatch(o -> approved.contains(o.schema_name)), "target");
    }

    static void checkColumns(Connection c, String namespace, int level) throws Exception
    {
        boolean metadata = level==0;
        var shape = JSON.readTree(resource("shape.json"));
        var snapshot = shape.path("frameworkRevisions").path(Integer.toString(level));
        var expected = metadata ? shape.get("metadata") : snapshot.isMissingNode() ? shape.get("framework") : snapshot;
        var columns = new HashMap<String,String>();
        try (var q = query(c,resource("columns.sql"),namespace); var rows = q.executeQuery())
        {
            while (rows.next()) columns.put(rows.getString(1),rows.getString(2));
        }
        var names = expected.fieldNames();
        while (names.hasNext())
        {
            String table = names.next();
            // The catalog comparison independently enforces exactly which tables exist at this level.
            if (metadata || columns.containsKey(table))
                require(expected.get(table).asText().equals(columns.get(table)),"history");
        }
    }

    void validate(Connection c) throws Exception
    {
        require(registered && binding != null && id.equals(binding.database_id), "target");
        Migration.validate(c,this);
    }
}

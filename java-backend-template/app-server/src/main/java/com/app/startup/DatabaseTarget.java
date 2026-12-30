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
    record Route(String host, int port, String server_addr, int server_port, long database_oid)
    {
        String display()
        {
            String entry = "连接入口 " + address(host, port);
            if (host.equals(server_addr) && port == server_port) return entry;
            return entry + "，PostgreSQL 服务端 " + address(server_addr, server_port);
        }

        private static String address(String host, int port)
        {
            return (host.contains(":") ? "[" + host + "]" : host) + ":" + port;
        }
    }
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    record Binding(int format, String project_id, String environment, String instance_id,
                   String database_name, UUID database_id, boolean dedicated, List<String> domains,
                   List<Route> approved_routes, List<String> approved_empty_schemas) {}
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
    final String instance;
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
        url = required("APP_JDBC_URL");
        endpoint = endpoint(url);
        require(project.matches("[a-z][a-z0-9]*(-[a-z0-9]+)*")
            && Set.of("local","test","production").contains(environment), "config");
        for (Path p = file; p != null; p = p.getParent()) require(!Files.isSymbolicLink(p), "target");
        binding = Files.notExists(file) ? null : readBinding(file);
        try (var q = c.createStatement(); ResultSet row = q.executeQuery("""
            SELECT current_database(),current_schema(),host(inet_server_addr()),inet_server_port(),
                   oid,pg_is_in_recovery() FROM pg_catalog.pg_database WHERE datname=current_database()
            """))
        {
            require(row.next() && !row.getBoolean(6), "target");
            database = row.getString(1);
            schema = row.getString(2);
            require(database.equals(endpoint.getPath().substring(1)) && (schema != null && schema.matches("[a-z][a-z0-9_]{0,62}") && !schema.startsWith("pg_")
                && !Set.of("information_schema","project_meta","agentscope","agent_app","light_app").contains(schema)), "target");
            require(!peerNames().contains(schema),"target");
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
        require(required("DATABASE_USERNAME").equals(Migration.scalar(c,"SELECT session_user")) && !exists(c,resource("ownership.sql")),"permission");
        if (!exists(c,"SELECT FROM pg_catalog.pg_namespace WHERE nspname='project_meta'"))
        {
            require(objects.isEmpty() && (binding == null || binding.database_id == null), "target");
            checkSchemas(c,Set.of());
            instance = route.server_addr()+":"+route.server_port();
            id = null;
            registered = false;
            return;
        }
        var shape = JSON.readTree(resource("shape.json"));
        var metadata = objects.stream().filter(o -> o.schema_name.equals("project_meta")).toList();
        require(metadata.size()==shape.get("metadataObjects").size() && new HashSet<>(metadata).equals(
            Set.of(JSON.treeToValue(shape.get("metadataObjects"), DbObject[].class))),"target");
        checkColumns(c,"project_meta",0);
        checkFunctions(c);
        reviewed(c,"project_meta","2");
        require(exists(c,"""
            SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='project_meta' AND c.relname='database_owner' AND c.relkind='r'
              AND c.relowner=n.nspowner
            """), "target");
        try (var q = c.createStatement(); var row = q.executeQuery("SELECT * FROM project_meta.database_owner"))
        {
            require(row.next() && row.getInt("format_version") == 2 && required("DATABASE_USERNAME").equals(row.getString("application_role")) && project.equals(row.getString("project_id"))
                && environment.equals(row.getString("environment")) && database.equals(row.getString("database_name")), "target");
            instance = row.getString("instance_id");
            id = row.getObject("database_id", UUID.class);
            require(id != null && (binding == null || (binding.instance_id.equals(row.getString("instance_id"))
                && (binding.database_id == null || id.equals(binding.database_id)))) && !row.next(), "target");
        }
        require(!exists(c,"SELECT FROM project_meta.managed_domain WHERE application_role<>session_user OR database_id<>?",id),"permission");
        require(!exists(c,"""
            SELECT FROM project_meta.managed_domain WHERE schema_name=? AND
               (service_id<>'java-backend' OR domain_id<>'application' OR engine<>'flyway')
            """,schema),"target");
        registered = exists(c,"SELECT FROM project_meta.managed_domain WHERE schema_name=?", schema);
        Set<String> domains = new HashSet<>();
        try (var q = c.createStatement(); var rows = q.executeQuery("SELECT schema_name FROM project_meta.managed_domain"))
        {
            while (rows.next()) domains.add(rows.getString(1));
        }
        domains.remove(schema);
        require(domains.isEmpty() || domains.containsAll(PEERS) && peerNames().containsAll(domains), "target");
        checkAgent(c, domains);
        var approved = new HashSet<>(domains);
        approved.add("project_meta");
        if (registered)
        {
            approved.add(schema);
            for (var plan : Stream.plans())
                if (exists(c,"SELECT FROM project_meta.revision_stream WHERE schema_name=? AND stream_id=? AND history_schema=?",
                           schema,plan.name(),plan.history())) approved.add(plan.history());
        }
        checkSchemas(c,approved);
    }

    static final Set<String> PEERS = Set.of("agentscope","agent_app");

    private static Set<String> peerNames() throws IOException
    {
        var names = new HashSet<>(PEERS);
        var business = JSON.readTree(resource("agent-business.json"));
        require(business.isObject(),"config");
        var keys = business.fieldNames();
        while (keys.hasNext())
        {
            String name = keys.next();
            require(name.matches("[a-z][a-z0-9_]{0,62}") && !name.startsWith("pg_")
                && !Set.of("application","app","public","project_meta","light_app","information_schema",
                          "java_framework_history","java_business_history").contains(name)
                && names.add(name) && business.get(name).isObject() && !business.get(name).isEmpty(),"config");
            for (var spec : business.get(name))
                require(spec.path("baseline").isTextual() && !spec.path("baseline").asText().isBlank()
                        && spec.path("objects").isArray() && !spec.path("objects").isEmpty()
                        && spec.path("requires_framework").isArray(),"config");
        }
        return names;
    }

    static Binding readBinding(Path file) throws IOException
    {
        require(Files.isRegularFile(file) && Files.size(file)<=65536,"target");
        var node = JSON.readTree(Files.readString(file));
        require(node.path("format").isIntegralNumber() && node.path("dedicated").isBoolean()
            && node.path("instance_id").isTextual() && node.path("database_name").isTextual()
            && node.path("project_id").isTextual() && node.path("environment").isTextual()
            && (!node.has("approved_empty_schemas") || node.get("approved_empty_schemas").isArray()),"target");
        var b = JSON.treeToValue(node,Binding.class);
        require(!node.has("database_id") || (b.database_id != null && b.database_id.toString().equals(node.get("database_id").textValue())),"target");
        require(b.instance_id.equals(b.instance_id.strip()) && b.instance_id.chars().noneMatch(Character::isISOControl),"target");
        require(new HashSet<>(b.approved_routes).size()==b.approved_routes.size(),"target");
        var reserved = b.approved_empty_schemas;
        if (reserved!=null) require(new HashSet<>(reserved).size()==reserved.size() && peerNames().containsAll(reserved),"target");
        for (var r : node.path("approved_routes"))
            require(r.path("host").isTextual() && r.path("server_addr").isTextual() && r.path("port").isIntegralNumber()
                && r.path("server_port").isIntegralNumber() && r.path("database_oid").isIntegralNumber(),"target");
        for (var r : b.approved_routes)
        {
            require(!r.host.isBlank() && r.host.equals(r.host.strip()) && r.server_addr.matches("[0-9a-fA-F:.]+")
                && (r.server_addr.contains(":") || r.server_addr.matches("[0-9]+(\\.[0-9]+){3}"))
                && r.port>0 && r.port<=65535 && r.server_port>0 && r.server_port<=65535
                && r.database_oid>0 && r.database_oid<=4294967295L,"target");
            java.net.InetAddress.getByName(r.server_addr);
        }
        return b;
    }

    private void checkSchemas(Connection c, Set<String> approved) throws Exception
    {
        require(objects.stream().allMatch(o -> approved.contains(o.schema_name)), "target");
        Set<String> seen = new HashSet<>();
        try (var q = c.createStatement(); var rows = q.executeQuery(resource("schema-owners.sql")))
        {
            while (rows.next())
            {
                String name = rows.getString(1);
                seen.add(name);
                boolean reserved = binding != null && binding.approved_empty_schemas != null && binding.approved_empty_schemas.contains(name);
                require(approved.contains(name) || name.equals(schema) || name.equals("public") || reserved,"target");
                if (name.equals("project_meta") || name.startsWith("java_") && name.endsWith("_history"))
                    require(rows.getBoolean("own"),"permission");
                else if (!name.equals("public") || name.equals(schema))
                    require(rows.getBoolean("approved") && rows.getBoolean("writable"),"permission");
            }
        }
        require(seen.containsAll(approved),"target");
    }

    private void checkAgent(Connection c, Set<String> domains) throws Exception
    {
        var checked = new HashSet<String>();
        try (var q = c.createStatement(); var rows = q.executeQuery(resource("agent-streams.sql")))
        {
            while (rows.next())
            {
                String name = rows.getString(1);
                require(domains.contains(name) && checked.add(name),"history");
                String raw = rows.getString(4);
                if (PEERS.contains(name))
                {
                    require(raw == null,"history");
                    reviewed(c,name,rows.getString(2));
                }
                else
                {
                    var spec = JSON.readTree(resource("agent-business.json")).path(name).path(rows.getString(2));
                    require(rows.getString(3).equals(spec.path("baseline").textValue()),"history");
                    var deps = spec.get("requires_framework");
                    if (deps.isEmpty()) require(raw==null,"history");
                    else
                    {
                        var revisions = List.of(JSON.treeToValue(deps,String[].class));
                        var expected = List.of(new Stream.Dependency("agent_app","agent_app",revisions));
                        require(new HashSet<>(revisions).size()==revisions.size()
                            && revisions.contains(Migration.scalar(c,"SELECT revision FROM project_meta.revision_stream WHERE schema_name='agent_app' AND stream_id='agent_app'"))
                            && raw!=null && JSON.readTree(raw).equals(JSON.valueToTree(expected)),"history");
                    }
                    require(!exists(c,resource("reviewed.sql"),name,spec.get("objects").toString()),"history");
                }
                try (var v = c.createStatement(); var versions = v.executeQuery("SELECT version_num FROM \""+name+"\".alembic_version"))
                {
                    require(versions.next() && rows.getString(2).equals(versions.getString(1)) && !versions.next(),"history");
                }
                var expected = new HashSet<>(Set.of(new DbObject(name,"table","alembic_version",""),
                    new DbObject(name,"index","alembic_version_pkc",""),
                    new DbObject(name,"constraint","alembic_version_pkc","alembic_version")));
                try (var m = query(c,"SELECT kind,object_name,parent_name FROM project_meta.managed_object WHERE schema_name=? AND stream_id=?",name,name);
                     var list = m.executeQuery())
                {
                    while (list.next()) expected.add(new DbObject(name,list.getString(1),list.getString(2),list.getString(3)));
                }
                var actual = objects.stream().filter(o -> name.equals(o.schema_name)).toList();
                require(actual.size()==expected.size() && expected.equals(new HashSet<>(actual)),"history");
            }
        }
        require(domains.equals(checked) && Integer.toString(domains.size()).equals(Migration.scalar(c,
            "SELECT count(*) FROM project_meta.revision_stream WHERE schema_name<>?", schema)),"history");
    }

    private static void reviewed(Connection c, String schema, String revision) throws Exception
    {
        var expected = JSON.readTree(resource("reviewed.json")).path(schema).path(revision);
        require(expected.isArray() && !expected.isEmpty() &&
            !exists(c,resource("reviewed.sql"),schema,JSON.writeValueAsString(expected)),"history");
    }

    private static void checkFunctions(Connection c) throws Exception
    {
        var pattern = java.util.regex.Pattern.compile("CREATE FUNCTION project_meta\\.(\\w+)\\(.*? AS \\$body\\$(.*?)\\$body\\$;",
                java.util.regex.Pattern.DOTALL);
        var matcher = pattern.matcher(resource("project-meta.sql"));
        var expected = new HashMap<String,String>();
        while (matcher.find()) expected.put(matcher.group(1),matcher.group(2));
        require(expected.size()==3,"history");
        try (var q = c.createStatement(); var rows = q.executeQuery(resource("functions.sql")))
        {
            while (rows.next()) require(rows.getString(2).equals(expected.remove(rows.getString(1))),"history");
        }
        require(expected.isEmpty(),"history");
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

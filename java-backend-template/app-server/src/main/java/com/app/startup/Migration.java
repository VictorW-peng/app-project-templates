package com.app.startup;

import static com.app.startup.DatabaseTarget.*;

import java.io.Console;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.datasource.AbstractDataSource;

/** All primary DDL is gated here. No Spring application context and no routed connection. */
final class Migration
{
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String HISTORY = "java_framework_history";
    private static final String VERSION = "3";
    record Item(String kind, String object_name, String parent_name) {}

    static void execute(Connection c, String sql, Object... params) throws SQLException
    {
        try (var q = query(c,sql,params)) { q.execute(); }
    }

    static String scalar(Connection c, String sql, Object... args) throws SQLException
    {
        try (var q = query(c, sql, args); var r = q.executeQuery())
        {
            require(r.next(), "history");
            return r.getString(1);
        }
    }

    static void lock(Connection c) throws SQLException
    {
        execute(c,"SET lock_timeout='30s'");
        execute(c,"SELECT pg_catalog.pg_advisory_lock(1095782476,1)");
    }

    static void sameDatabase(Connection a, Connection b) throws SQLException
    {
        long first = RANDOM.nextLong() & Long.MAX_VALUE;
        long second = RANDOM.nextLong() & Long.MAX_VALUE;
        require(first != second, "target");
        long pidA = Long.parseLong(scalar(a,"SELECT pg_backend_pid()"));
        long pidB = Long.parseLong(scalar(b,"SELECT pg_backend_pid()"));
        require(exists(a,"SELECT 1 WHERE pg_try_advisory_lock(?)", first), "target");
        try
        {
            require(exists(b,"SELECT 1 WHERE pg_try_advisory_lock(?)", second), "target");
            try
            {
                require(observed(b,pidA,first) && observed(a,pidB,second), "target");
            }
            finally { execute(b,"SELECT pg_advisory_unlock(?)", second); }
        }
        finally { execute(a,"SELECT pg_advisory_unlock(?)", first); }
        require(!observed(b,pidA,first) && !observed(a,pidB,second), "target");
    }

    private static boolean observed(Connection c, long pid, long key) throws SQLException
    {
        return exists(c,"""
            SELECT FROM pg_catalog.pg_locks WHERE locktype='advisory' AND mode='ExclusiveLock'
              AND granted AND pid=? AND database=(SELECT oid FROM pg_database WHERE datname=current_database())
              AND classid::bigint=? AND objid::bigint=? AND objsubid=1
            """,pid,key >>> 32,key & 0xffffffffL);
    }

    static Binding confirm(DatabaseTarget t)
    {
        if (t.binding != null) return t.binding;
        Console console = System.console();
        require(console != null && !"production".equals(t.environment), "target");
        String answer = console.readLine("Confirm dedicated database %s on %s:%d for %s (%s), schema %s. Type yes: ",
            t.database,t.route.server_addr(),t.route.server_port(),t.project,t.environment,t.schema);
        require("yes".equals(answer), "target");
        return new Binding(1,t.project,t.environment,t.route.server_addr()+":"+t.route.server_port(),
            t.database,t.id,true,List.of("application"),List.of(t.route));
    }

    static void persist(DatabaseTarget t, Binding approved, UUID id) throws Exception
    {
        if (id.equals(approved.database_id()) && Files.exists(t.file)) return;
        require(t.binding == null ? !Files.exists(t.file) : t.binding.equals(JSON.readValue(t.file.toFile(),Binding.class)), "target");
        Files.createDirectories(t.file.getParent());
        Path tmp = Files.createTempFile(t.file.getParent(), "target-", ".tmp");
        try
        {
            JSON.writeValue(tmp.toFile(), new Binding(1,t.project,t.environment,approved.instance_id(),t.database,
                id,approved.dedicated(),approved.domains(),approved.approved_routes()));
            if (t.binding == null) Files.move(tmp,t.file);
            else Files.move(tmp,t.file,java.nio.file.StandardCopyOption.ATOMIC_MOVE,java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        }
        finally { Files.deleteIfExists(tmp); }
    }

    static void prepare(Connection c) throws Exception
    {
        DatabaseTarget pre = new DatabaseTarget(c);
        Binding approved = confirm(pre);
        String mode = System.getenv().getOrDefault("DATABASE_MIGRATION_MODE",
            pre.environment.equals("local") && approved.dedicated() ? "auto" : "validate");
        require(Set.of("validate","auto").contains(mode),"config");
        if ("validate".equals(mode))
        {
            pre.validate(c);
            return;
        }
        require(approved.dedicated() && !"production".equals(pre.environment),"permission");
        lock(c);
        DatabaseTarget target = new DatabaseTarget(c);
        require(target.route.equals(pre.route) && target.schema.equals(pre.schema)
            && (target.id == null || pre.id == null || target.id.equals(pre.id)), "target");
        if (target.id != null)
            require(exists(c,"SELECT FROM project_meta.database_owner WHERE instance_id=?",approved.instance_id()),"target");
        UUID id = target.id == null ? UUID.randomUUID() : target.id;
        migrate(c,target,approved,id);
        persist(target,approved,id);
        new DatabaseTarget(c).validate(c);
    }

    static int history(Connection c, DatabaseTarget t) throws Exception
    {
        int level = 0;
        if (exists(c,"SELECT 1 WHERE to_regclass('java_framework_history.flyway_schema_history') IS NOT NULL"))
        {
            try (var q = c.createStatement(); var rows = q.executeQuery("""
                SELECT version,success,script FROM java_framework_history.flyway_schema_history
                WHERE installed_rank > 0 ORDER BY installed_rank
                """))
            {
                var scripts = List.of("V1__application.sql","V2__xinjing.sql","V3__agent_permission.sql");
                while (rows.next())
                {
                    require(level < scripts.size() && scripts.get(level).equals(rows.getString(3))
                        && rows.getBoolean(2) && Integer.toString(++level).equals(rows.getString(1)), "history");
                }
            }
        }
        Set<Item> actual = new HashSet<>();
        for (DbObject obj : t.objects)
        {
            if (obj.schema_name().equals(t.schema)) actual.add(new Item(obj.kind(),obj.object_name(),obj.parent_name()));
        }
        Set<Item> expected = level == 0 ? Set.of() :
            Set.of(JSON.readValue(resource("objects-"+Math.min(level,2)+".json"),Item[].class));
        require(actual.equals(expected), "history");
        return level;
    }

    private static void migrate(Connection c, DatabaseTarget t, Binding approval, UUID id) throws Exception
    {
        int level = history(c,t);
        boolean pending = false;
        if (t.registered)
        {
            require(exists(c,"SELECT FROM project_meta.managed_domain WHERE schema_name=? AND migration_role=session_user",
                t.schema), "permission");
            try (var q = query(c,"SELECT * FROM project_meta.revision_stream WHERE schema_name=? AND stream_id='framework'",t.schema);
                 var row = q.executeQuery())
            {
                if (row.next())
                {
                    require(HISTORY.equals(row.getString("history_schema"))
                        && "flyway_schema_history".equals(row.getString("history_table")), "history");
                    pending = "preparing".equals(row.getString("state"));
                    if (pending) require(VERSION.equals(row.getString("target")), "history");
                    else require(Integer.toString(level).equals(row.getString("revision")), "history");
                }
                else require(level == 0, "history");
            }
        }
        else require(level == 0, "history");
        if (level == 3 && !pending) return;
        c.setAutoCommit(false);
        try
        {
            if (t.id == null)
            {
                try (var statement = c.createStatement()) { statement.execute(resource("project-meta.sql")); }
                execute(c,"""
                    INSERT INTO project_meta.database_owner(project_id,environment,instance_id,database_name,database_id)
                    VALUES (?,?,?,current_database(),?)
                    """,t.project,t.environment,approval.instance_id(),id);
            }
            if (!t.registered)
                execute(c,"SELECT project_meta.approve_domain(?,'java-backend','application','flyway',session_user::text,session_user::text)",t.schema);
            if (!pending)
            {
                if (level == 0) execute(c,"CREATE SCHEMA java_framework_history");
                execute(c,"""
                    SELECT project_meta.begin_stream(?,'framework','java_framework_history','flyway_schema_history',
                       '1',?, '3',NULL,?::jsonb)
                    """,t.schema,level == 0 ? null : Integer.toString(level),resource("objects-2.json"));
            }
            c.commit();
        }
        catch (Exception error) { c.rollback(); throw error; }
        finally { c.setAutoCommit(true); }
        var source = new AbstractDataSource()
        {
            @Override public Connection getConnection() throws SQLException
            {
                Connection physical = connect();
                try
                {
                    sameDatabase(c,physical);
                    require(t.schema.equals(scalar(physical,"SELECT current_schema()")), "target");
                    return physical;
                }
                catch (RuntimeException | SQLException error) { physical.close(); throw error; }
            }
            @Override public Connection getConnection(String username, String password) throws SQLException
            {
                throw new SQLException("Explicit connection overrides are prohibited");
            }
        };
        Flyway.configure().dataSource(source).defaultSchema(HISTORY).schemas(HISTORY)
            .locations("classpath:db/framework").createSchemas(false).baselineOnMigrate(false)
            .cleanDisabled(true).outOfOrder(false).validateOnMigrate(true)
            .placeholders(java.util.Map.of("appSchema",t.schema)).load().migrate();
        require(history(c,new DatabaseTarget(c)) == 3, "history");
        execute(c,"SELECT project_meta.finish_stream(?,'framework','3')",t.schema);
    }
}

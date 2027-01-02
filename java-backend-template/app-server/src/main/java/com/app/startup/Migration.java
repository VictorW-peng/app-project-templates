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
        require(first != 0 && second != 0 && first != second, "target");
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
        require(pidA==Long.parseLong(scalar(a,"SELECT pg_backend_pid()"))
            && pidB==Long.parseLong(scalar(b,"SELECT pg_backend_pid()")), "target");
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
        require(console != null && !"1".equals(System.getenv("STARTUP_MACHINE_RESULT")) && !"production".equals(t.environment), "target");
        String answer = console.readLine("%s%n数据库 %s，schema %s，OID %d%n确认这是 %s（%s）的专用数据库？输入 yes 继续：",
            t.route.display(), t.database, t.schema, t.route.database_oid(), t.project, t.environment);
        require("yes".equals(answer), "target");
        return new Binding(1,t.project,t.environment,t.instance,
            t.database,null,true,List.of("application"),List.of(t.route),null);
    }

    static void persist(DatabaseTarget t, Binding approved, UUID id) throws Exception
    {
        if (id!=null && id.equals(approved.database_id()) && Files.exists(t.file)) return;
        require(t.binding == null ? !Files.exists(t.file) : t.binding.equals(readBinding(t.file)), "target");
        Files.createDirectories(t.file.getParent());
        Path tmp = Files.createTempFile(t.file.getParent(), "target-", ".tmp");
        try
        {
            JSON.writeValue(tmp.toFile(), new Binding(1,t.project,t.environment,approved.instance_id(),t.database,
                id,approved.dedicated(),approved.domains(),approved.approved_routes(),approved.approved_empty_schemas()));
            if (t.binding == null) Files.move(tmp,t.file);
            else
            {
                var posix = java.nio.file.attribute.PosixFileAttributeView.class;
                var view = Files.getFileAttributeView(t.file,posix,java.nio.file.LinkOption.NOFOLLOW_LINKS);
                if (view != null)
                {
                    var attrs = view.readAttributes();
                    var rights = java.nio.file.attribute.PosixFilePermissions.fromString("rw-r-----");
                    if (attrs.permissions().contains(java.nio.file.attribute.PosixFilePermission.GROUP_READ))
                    {
                        require(rights.containsAll(attrs.permissions()) && Files.getOwner(tmp).equals(attrs.owner()),"permission");
                        var output = Files.getFileAttributeView(tmp,posix);
                        output.setGroup(attrs.group());
                        output.setPermissions(rights);
                    }
                }
                Files.move(tmp,t.file,java.nio.file.StandardCopyOption.ATOMIC_MOVE,java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            }
        }
        finally { Files.deleteIfExists(tmp); }
    }

    private static void preflight(DatabaseTarget target, Binding approved) throws Exception
    {
        if (approved.database_id()!=null) return;
        Path parent = target.file.getParent();
        Files.createDirectories(parent);
        if (target.binding!=null)
        {
            require(Files.isWritable(target.file) && approved.equals(readBinding(target.file)),"permission");
            if (Files.getFileStore(target.file).supportsFileAttributeView("posix"))
            {
                var allowed = java.nio.file.attribute.PosixFilePermissions.fromString("rw-r-----");
                require(allowed.containsAll(Files.getPosixFilePermissions(target.file)),"permission");
            }
        }
        Path a = Files.createTempFile(parent,"probe-",".tmp");
        try
        {
            if (target.binding!=null) require(Files.getOwner(a).equals(Files.getOwner(target.file)),"permission");
            Path b = Files.createTempFile(parent,"replace-",".tmp");
            try { Files.move(a,b,java.nio.file.StandardCopyOption.ATOMIC_MOVE,java.nio.file.StandardCopyOption.REPLACE_EXISTING); }
            finally { Files.deleteIfExists(b); }
        }
        finally { Files.deleteIfExists(a); }
        if (target.binding==null) persist(target,approved,null);
    }

    static void prepare(Connection c, boolean explicit, boolean startup) throws Exception
    {
        c.setReadOnly(true);
        var pre = new DatabaseTarget(c);
        if (explicit || startup) require(pre.binding!=null,"target");
        Binding approved = confirm(pre);
        String mode = required("DATABASE_MIGRATION_MODE");
        require(Set.of("validate","auto").contains(mode),"config");
        if (!explicit && "validate".equals(mode))
        {
            if (startup || approved.database_id()!=null) pre.validate(c);
            else
            {
                require(pre.registered,"history");
                validate(c,pre);
                preflight(pre,approved);
                var checked = new DatabaseTarget(c);
                require(approved.equals(checked.binding) && checked.route.equals(pre.route)
                        && pre.id.equals(checked.id) && checked.registered,"target");
                validate(c,checked);
                persist(checked,approved,checked.id);
            }
            c.setReadOnly(false);
            return;
        }
        require(approved.dedicated() && (!startup || approved.database_id()!=null),"permission");
        lock(c);
        try
        {
            var target = new DatabaseTarget(c);
            require(target.route.equals(pre.route) && target.schema.equals(pre.schema)
                && java.util.Objects.equals(pre.binding,target.binding) && (pre.id==null || pre.id.equals(target.id)), "target");
            if (target.id!=null) require(target.instance.equals(approved.instance_id()),"target");
            preflight(target,approved);
            var checked = new DatabaseTarget(c);
            require(approved.equals(checked.binding) && checked.route.equals(pre.route),"target");
            UUID id = checked.id == null ? UUID.randomUUID() : checked.id;
            c.setReadOnly(false);
            migrate(c,checked,approved,id);
            persist(checked,approved,id);
            new DatabaseTarget(c).validate(c);
        }
        finally
        {
            // prepare 复用此连接开通首管。会话锁不会随迁移事务提交而释放。
            execute(c,"SELECT pg_catalog.pg_advisory_unlock(1095782476,1)");
        }
    }

    static java.util.Map<Stream,Stream.State> inspect(Connection c, DatabaseTarget t, String role) throws Exception
    {
        var plans = Stream.plans();
        var states = new java.util.LinkedHashMap<Stream,Stream.State>();
        if (t.registered)
        {
            require(exists(c,"""
                SELECT FROM project_meta.managed_domain WHERE schema_name=? AND application_role::text=?
                """,t.schema,role),"permission");
            require(!exists(c,"SELECT FROM project_meta.revision_stream WHERE schema_name=? AND stream_id NOT IN ('framework',?)",
                t.schema,plans.get(plans.size()-1).name()),"history");
        }
        Set<Item> expected = new HashSet<>();
        int framework = 0;
        for (var plan : plans)
        {
            var state = plan.inspect(c,t);
            states.put(plan,state);
            if (plan.name().equals("framework")) framework=state.level();
            else
            {
                int original = states.get(plans.get(0)).origin();
                if (state.origin()>0) require(plan.at(state.origin()).framework().contains(Integer.toString(original)),"history");
                for (int i=Math.min(plan.head(),state.origin()+1); i<=plan.head(); i++)
                    require(plan.at(i).framework().contains(Integer.toString(plans.get(0).head())),"history");
            }
            expected.addAll(plan.objects(state.level()));
            plan.permissions(c,t.schema,role,state.level());
            Set<Item> history = new HashSet<>();
            for (DbObject o : t.objects)
                if (o.schema_name().equals(plan.history())) history.add(new Item(o.kind(),o.object_name(),o.parent_name()));
            require((state.level()==0 && history.isEmpty()) || history.equals(Set.of(
                new Item("table","flyway_schema_history",""),new Item("index","flyway_schema_history_pk",""),
                new Item("index","flyway_schema_history_s_idx",""),
                new Item("constraint","flyway_schema_history_pk","flyway_schema_history"))),"history");
        }
        Set<Item> actual = new HashSet<>();
        for (DbObject o : t.objects)
            if (o.schema_name().equals(t.schema)) actual.add(new Item(o.kind(),o.object_name(),o.parent_name()));
        require(actual.equals(expected),"history");
        if (framework>0) checkColumns(c,t.schema,framework);
        if (t.registered)
        {
            try (var q = query(c,"SELECT requires_framework FROM project_meta.revision_stream WHERE schema_name<>? AND requires_framework IS NOT NULL",t.schema);
                 var rows = q.executeQuery())
            {
                while (rows.next())
                {
                    var deps = JSON.readValue(rows.getString(1),Stream.Dependency[].class);
                    require(deps.length>0,"history");
                    var keys = new HashSet<List<String>>();
                    for (var dep : deps)
                    {
                        require(keys.add(List.of(dep.schema_name(),dep.stream_id())) && !dep.revisions().isEmpty()
                            && dep.revisions().stream().noneMatch(String::isBlank)
                            && new HashSet<>(dep.revisions()).size()==dep.revisions().size(),"history");
                        require(dep.revisions().contains(scalar(c,
                            "SELECT revision FROM project_meta.revision_stream WHERE schema_name=? AND stream_id=?",
                            dep.schema_name(),dep.stream_id())),"history");
                        if (!dep.schema_name().equals(t.schema)) continue;
                        var plan = plans.stream().filter(p -> p.name().equals(dep.stream_id())).findFirst().orElseThrow();
                        require(states.get(plan).origin()>0 && dep.revisions().contains(Integer.toString(states.get(plan).origin()))
                            && dep.revisions().contains(Integer.toString(plan.head())),"history");
                    }
                }
            }
        }
        return states;
    }

    static void validate(Connection c, DatabaseTarget t) throws Exception
    {
        String role = scalar(c,"SELECT session_user");
        inspect(c,t,role).forEach((plan,state) ->
            require(state.level()==plan.head() && !state.pending(),"history"));
    }

    private static void migrate(Connection c, DatabaseTarget t, Binding approval, UUID id) throws Exception
    {
        String role = scalar(c,"SELECT session_user");
        var states = inspect(c,t,role);
        if (states.values().stream().anyMatch(state -> state.level()==0 && !state.pending()))
            require(exists(c,"SELECT WHERE has_database_privilege(current_database(), 'CREATE')"),"permission");
        states.entrySet().removeIf(e -> !e.getValue().pending() && e.getKey().head()==e.getValue().level());
        if (states.isEmpty()) return;
        // Register every participating target before Flyway commits any revision. A restart
        // can then distinguish the original compatible pair from a partially executed plan.
        boolean resume = states.values().stream().anyMatch(Stream.State::pending);
        require(!resume || states.values().stream().allMatch(Stream.State::pending),"history");
        c.setAutoCommit(false);
        try
        {
            if (t.id == null)
            {
                try (var statement = c.createStatement())
                {
                    statement.execute(resource("project-meta.sql").replace("\r\n","\n"));
                }
                execute(c,"""
                    INSERT INTO project_meta.database_owner(project_id,environment,instance_id,database_name,database_id)
                    VALUES (?,?,?,current_database(),?)
                    """,t.project,t.environment,approval.instance_id(),id);
            }
            if (!t.registered)
                execute(c,"SELECT project_meta.approve_domain(?,'java-backend','application','flyway')",t.schema);
            for (var entry : states.entrySet())
            {
                var plan = entry.getKey();
                var state = entry.getValue();
                if (!state.pending())
                {
                    if (state.level()==0) execute(c,"CREATE SCHEMA "+plan.history());
                    var deps = plan.dependencies(t.schema,plan.head());
                    execute(c,"""
                        SELECT project_meta.begin_stream(?,?,?,'flyway_schema_history','1',?,?,?,?::jsonb)
                        """,t.schema,plan.name(),plan.history(),state.level()==0 ? null : Integer.toString(state.level()),
                        Integer.toString(plan.head()),deps==null ? null : JSON.writeValueAsString(deps),
                        JSON.writeValueAsString(plan.objects(plan.head())));
                }
            }
            c.commit();
        }
        catch (Exception error) { c.rollback(); throw error; }
        finally { c.setAutoCommit(true); }
        String schema=t.schema;
        for (var plan : states.keySet())
        {
            var source = new AbstractDataSource()
            {
                @Override public Connection getConnection() throws SQLException
                {
                    Connection physical = connect();
                    try
                    {
                        sameDatabase(c,physical);
                        require(schema.equals(scalar(physical,"SELECT current_schema()"))
                            && role.equals(scalar(physical,"SELECT session_user")), "target");
                        return physical;
                    }
                    catch (RuntimeException | SQLException error) { physical.close(); throw error; }
                }
                @Override public Connection getConnection(String username, String password) throws SQLException
                {
                    throw new SQLException("Explicit connection overrides are prohibited");
                }
            };
            Flyway.configure().dataSource(source).defaultSchema(plan.history()).schemas(plan.history())
                .locations("classpath:db/"+plan.name()).createSchemas(false).baselineOnMigrate(false)
                .target(Integer.toString(plan.head())).cleanDisabled(true).outOfOrder(false).validateOnMigrate(true)
                .placeholders(java.util.Map.of("appSchema",schema)).load().migrate();
        }
        t = new DatabaseTarget(c);
        inspect(c,t,role).forEach((plan,state) -> require(state.level()==plan.head(),"history"));
        c.setAutoCommit(false);
        try
        {
            for (var entry : states.entrySet())
            {
                var plan = entry.getKey();
                execute(c,"SELECT project_meta.finish_stream(?,?,?)",schema,plan.name(),Integer.toString(plan.head()));
            }
            c.commit();
        }
        catch (Exception error) { c.rollback(); throw error; }
        finally { c.setAutoCommit(true); }
    }
}

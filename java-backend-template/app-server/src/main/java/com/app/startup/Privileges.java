package com.app.startup;

import static com.app.startup.DatabaseTarget.*;
import static com.app.startup.Migration.*;

import java.sql.Connection;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Only reviewed DML. No schema-wide or default table grants. */
final class Privileges
{
    // Existing installations are checked against the exact privileges of their original revision.
    static final Map<String,String> LEGACY = Map.ofEntries(
        Map.entry("sys_dept","SELECT"), Map.entry("sys_post","SELECT"),
        Map.entry("sys_config","SELECT"), Map.entry("sys_dict_type","SELECT"),
        Map.entry("sys_dict_data","SELECT"), Map.entry("sys_user_post","SELECT"),
        Map.entry("sys_role_dept","SELECT"), Map.entry("sys_user","SELECT,INSERT,UPDATE"),
        Map.entry("sys_role","SELECT,INSERT,UPDATE"), Map.entry("sys_menu","SELECT,INSERT,UPDATE,DELETE"),
        Map.entry("sys_user_role","SELECT,INSERT,DELETE"), Map.entry("sys_role_menu","SELECT,INSERT,DELETE"),
        Map.entry("sys_cache_entry","SELECT,INSERT,UPDATE,DELETE"),
        Map.entry("sys_oper_log","SELECT,INSERT"), Map.entry("sys_logininfor","SELECT,INSERT"),
        Map.entry("sys_xinjing_identity","SELECT,INSERT,UPDATE"));

    static final Map<String,String> FRAMEWORK;
    static
    {
        var grants = new java.util.HashMap<>(LEGACY);
        grants.put("sys_menu","SELECT");
        FRAMEWORK = Map.copyOf(grants);
    }

    static boolean managed(Item item)
    {
        return Set.of("table","view","materialized_view","sequence").contains(item.kind());
    }

    static Set<String> access(String kind, String grants)
    {
        if (kind.equals("sequence"))
        {
            if (grants==null) return Set.of();
            require(Set.of("USAGE","USAGE,SELECT").contains(grants),"permission");
        }
        else if (kind.equals("table"))
            require(grants!=null && Set.of("SELECT","INSERT","UPDATE","DELETE").containsAll(List.of(grants.split(",",-1))),"permission");
        else require("SELECT".equals(grants),"permission");
        return Set.of(grants.split(","));
    }

    static void role(Connection c, String runtime, String owner, String env) throws Exception
    {
        if (runtime.equals(owner)) require(!"production".equals(env),"permission");
        else
        {
            require(exists(c,resource("runtime-role.sql"),runtime,owner),"permission");
            require(!exists(c,"""
                SELECT FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
                WHERE d.defaclrole=(SELECT oid FROM pg_roles WHERE rolname::text=?)
                AND d.defaclobjtype IN ('r','S') AND a.grantee<>d.defaclrole
                """,owner),"permission");
        }
    }

    static void schema(Connection c, String role, String schema, boolean grant) throws Exception
    {
        if (grant)
        {
            try (var s = c.createStatement())
            {
                s.execute("GRANT USAGE ON SCHEMA "+s.enquoteIdentifier(schema,true)+" TO "+s.enquoteIdentifier(role,true));
            }
        }
        require(exists(c,"SELECT WHERE has_schema_privilege(?::name,?::text,'USAGE')",role,schema),"permission");
    }

    static void table(Connection c, String role, String schema, String table, String grants, boolean grant) throws Exception
    {
        object(c,role,schema,table,"table",access("table",grants),grant ? Set.of() : null);
    }

    static void object(Connection c, String role, String schema, String table, String kind,
                       Set<String> expected, Set<String> previous) throws Exception
    {
        try (var s = c.createStatement())
        {
            String name = s.enquoteIdentifier(schema,true)+"."+s.enquoteIdentifier(table,true);
            boolean sequence = kind.equals("sequence");
            String on = " ON "+(sequence ? "SEQUENCE " : "TABLE ")+name;
            String login = s.enquoteIdentifier(role,true);
            if (previous != null)
            {
                var removed = new java.util.TreeSet<>(previous);
                removed.removeAll(expected);
                var added = new java.util.TreeSet<>(expected);
                added.removeAll(previous);
                if (!removed.isEmpty()) s.execute("REVOKE "+String.join(",",removed)+on+" FROM "+login);
                if (!added.isEmpty()) s.execute("GRANT "+String.join(",",added)+on+" TO "+login);
            }
            if (sequence)
            {
                try (var q = query(c,"""
                    SELECT op, has_sequence_privilege(?::name,?::text,op)
                    FROM unnest(ARRAY['USAGE','SELECT','UPDATE']) AS op
                    """,role,name); var rows = q.executeQuery())
                {
                    while (rows.next()) require(expected.contains(rows.getString(1))==rows.getBoolean(2),"permission");
                }
                return;
            }
            try (var q = query(c,"""
                SELECT op, has_table_privilege(?::name,?::text,op),
                  CASE WHEN op IN ('INSERT','UPDATE','SELECT','REFERENCES') THEN
                    has_any_column_privilege(?::name,?::text,op) ELSE false END
                FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS op
                """,role,name,role,name); var rows = q.executeQuery())
            {
                while (rows.next()) require(expected.contains(rows.getString(1)) ? rows.getBoolean(2)
                    : !(rows.getBoolean(2) || rows.getBoolean(3)), "permission");
            }
        }
    }
}

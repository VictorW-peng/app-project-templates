package com.app.startup;

import static com.app.startup.DatabaseTarget.*;
import static com.app.startup.Migration.*;

import java.sql.Connection;
import java.util.Map;
import java.util.Set;

/** Only reviewed DML. No schema-wide or default table grants. */
final class Privileges
{
    static final Map<String,String> FRAMEWORK = Map.ofEntries(
        Map.entry("sys_dept","SELECT"), Map.entry("sys_post","SELECT"),
        Map.entry("sys_config","SELECT"), Map.entry("sys_dict_type","SELECT"),
        Map.entry("sys_dict_data","SELECT"), Map.entry("sys_user_post","SELECT"),
        Map.entry("sys_role_dept","SELECT"), Map.entry("sys_user","SELECT,INSERT,UPDATE"),
        Map.entry("sys_role","SELECT,INSERT,UPDATE"), Map.entry("sys_menu","SELECT,INSERT,UPDATE,DELETE"),
        Map.entry("sys_user_role","SELECT,INSERT,DELETE"), Map.entry("sys_role_menu","SELECT,INSERT,DELETE"),
        Map.entry("sys_cache_entry","SELECT,INSERT,UPDATE,DELETE"),
        Map.entry("sys_oper_log","SELECT,INSERT"), Map.entry("sys_logininfor","SELECT,INSERT"),
        Map.entry("sys_xinjing_identity","SELECT,INSERT,UPDATE"));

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
        var expected = Set.of(grants.split(","));
        require(!expected.isEmpty() && Set.of("SELECT","INSERT","UPDATE","DELETE").containsAll(expected),"permission");
        try (var s = c.createStatement())
        {
            String name = s.enquoteIdentifier(schema,true)+"."+s.enquoteIdentifier(table,true);
            if (grant) s.execute("GRANT "+grants+" ON TABLE "+name+" TO "+s.enquoteIdentifier(role,true));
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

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
        grants.put("sys_xinjing_ticket_jti","SELECT,INSERT,DELETE");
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

}

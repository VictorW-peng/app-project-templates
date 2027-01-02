package com.app.startup;

import static com.app.startup.DatabaseTarget.*;
import static com.app.startup.Migration.*;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.util.*;
import java.util.zip.CRC32;

/** Releases contain cumulative manifests. An empty business plan owns no history. */
record Stream(String name, List<Revision> releases)
{
    record Revision(String script, List<Item> objects, Map<String,String> grants, List<String> framework) {}
    record Dependency(String schema_name, String stream_id, List<String> revisions) {}
    record State(int level, int origin, boolean pending) {}

    static List<Stream> plans() throws Exception
    {
        var first = List.of(JSON.readValue(resource("objects-1.json"),Item[].class));
        var second = List.of(JSON.readValue(resource("objects-2.json"),Item[].class));
        var plans = new ArrayList<Stream>();
        plans.add(new Stream("framework",List.of(
            new Revision("V1__application.sql",first,Privileges.LEGACY,null),
            new Revision("V2__xinjing.sql",second,Privileges.LEGACY,null),
            new Revision("V3__agent_permission.sql",second,Privileges.LEGACY,null),
            new Revision("V4__reserved_admin.sql",List.of(JSON.readValue(resource("objects-4.json"),Item[].class)),
                Privileges.FRAMEWORK,null),
            new Revision("V5__xinjing_ticket_jti.sql",List.of(JSON.readValue(resource("objects-5.json"),Item[].class)),
                Privileges.FRAMEWORK,null))));
        var business = List.of(JSON.readValue(resource("business/plan.json"),Revision[].class));
        if (!business.isEmpty()) plans.add(new Stream("business",business));
        Set<Item> seen = new HashSet<>();
        for (Stream plan : plans)
        {
            for (int i=1; i<=plan.head(); i++)
            {
                Revision rev = plan.at(i);
                require(rev.script.matches("V"+i+"__[a-z0-9_]+[.]sql"),"history");
                require(!resource(plan.name+"/"+rev.script).isBlank(),"history");
                require(new HashSet<>(rev.objects).size() == rev.objects.size(),"history");
                for (Item item : rev.objects)
                {
                    require(!seen.contains(item) && item.object_name().matches("[a-z][a-z0-9_]{0,62}"),"history");
                    if (Privileges.managed(item)) Privileges.access(item.kind(),rev.grants.get(item.object_name()));
                }
                if (plan.name.equals("business"))
                {
                    require(rev.grants.keySet().stream().allMatch(key -> rev.objects.stream()
                        .anyMatch(o -> Privileges.managed(o) && o.object_name().equals(key))),"permission");
                    require(!rev.framework.isEmpty() && rev.framework.size()==new HashSet<>(rev.framework).size()
                        && rev.framework.stream().allMatch(v -> v.matches("[1-9][0-9]*")), "history");
                }
            }
            seen.addAll(plan.at(plan.head()).objects);
        }
        return plans;
    }

    static String heads() throws Exception
    {
        return plans().stream().map(p -> p.name()+"="+p.head()).collect(java.util.stream.Collectors.joining(","));
    }

    int head() { return releases.size(); }
    Revision at(int level) { return releases.get(level-1); }
    String history() { return "java_"+name+"_history"; }
    List<Item> objects(int level) { return level==0 ? List.of() : at(level).objects; }
    List<Dependency> dependencies(String schema, int level)
    {
        return name.equals("framework") ? null : List.of(new Dependency(schema,"framework",at(level).framework));
    }

    State inspect(Connection c, DatabaseTarget t) throws Exception
    {
        int level = 0;
        if (exists(c,"SELECT WHERE to_regclass(?) IS NOT NULL",history()+".flyway_schema_history"))
        {
            try (var q = c.createStatement(); var rows = q.executeQuery(
                "SELECT version,success,script,checksum FROM "+history()+".flyway_schema_history WHERE installed_rank>0 ORDER BY installed_rank"))
            {
                while (rows.next())
                {
                    require(++level<=head() && at(level).script.equals(rows.getString(3))
                        && rows.getBoolean(2) && Integer.toString(level).equals(rows.getString(1)), "history");
                    var crc = new CRC32();
                    resource(name+"/"+at(level).script).lines().forEach(line -> crc.update(line.getBytes(StandardCharsets.UTF_8)));
                    require((int)crc.getValue()==rows.getInt(4) && !rows.wasNull(),"history");
                }
            }
        }
        if (t.registered)
        {
            try (var q = query(c,"SELECT * FROM project_meta.revision_stream WHERE schema_name=? AND stream_id=?",t.schema,name);
                 var row = q.executeQuery())
            {
                if (row.next())
                {
                    require(history().equals(row.getString("history_schema")) && "1".equals(row.getString("baseline"))
                        && "flyway_schema_history".equals(row.getString("history_table")),"history");
                    boolean pending = "preparing".equals(row.getString("state"));
                    int target = pending ? head() : level;
                    int origin = row.getString("revision")==null ? 0 : Integer.parseInt(row.getString("revision"));
                    require(target>0 && Integer.toString(target).equals(row.getString("target"))
                        && (pending ? origin<=level && origin<target : origin==level),"history");
                    String deps = row.getString("requires_framework");
                    require(Objects.equals(dependencies(t.schema,target),
                        deps==null ? null : List.of(JSON.readValue(deps,Dependency[].class))),"history");
                    Set<Item> registered = new HashSet<>();
                    try (var x = query(c,"SELECT kind,object_name,parent_name FROM project_meta.managed_object WHERE schema_name=? AND stream_id=?",t.schema,name);
                         var r = x.executeQuery())
                    {
                        while (r.next()) registered.add(new Item(r.getString(1),r.getString(2),r.getString(3)));
                    }
                    require(registered.equals(Set.copyOf(objects(target))),"history");
                    return new State(level,origin,pending);
                }
            }
        }
        require(level==0,"history");
        return new State(0,0,false);
    }

    void permissions(Connection c, String schema, String role, int level) throws Exception
    {
        if (level==0) return;
        require(exists(c,"SELECT WHERE has_schema_privilege(?, 'USAGE')",schema),"permission");
        for (Item item : objects(level))
        {
            if (!Privileges.managed(item)) continue;
            String key = item.object_name();
            String function = item.kind().equals("sequence") ? "has_sequence_privilege" : "has_table_privilege";
            for (var operation : Privileges.access(item.kind(),at(level).grants.get(key)))
                require(exists(c,"SELECT WHERE "+function+"(?::name,?,?)",role,schema+"."+key,operation),"permission");
        }
    }
}

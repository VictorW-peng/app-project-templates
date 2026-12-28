package com.app.startup;

import static com.app.startup.DatabaseTarget.*;
import static com.app.startup.Migration.*;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.security.SecureRandom;
import java.sql.Connection;

/** Private job pipe plus live, role-bound lock proof. No reusable receipt. */
final class Handoff
{
    private static final long RESPONSE = 1L << 61;
    private static boolean held(Connection c, long key, String role) throws Exception
    {
        return exists(c,"""
            SELECT 1 FROM pg_catalog.pg_locks l JOIN pg_catalog.pg_stat_activity a ON l.pid=a.pid
            WHERE l.locktype='advisory' AND l.mode='ExclusiveLock' AND l.granted AND l.objsubid=1
              AND l.database=(SELECT oid FROM pg_database WHERE datname=current_database())
              AND l.classid::bigint=? AND l.objid::bigint=? AND a.usename::text=?
            """,key >>> 32,key & 0xffffffffL,role);
    }

    static void offer(Connection job, String role, DatabaseTarget target, PrintStream channel) throws Exception
    {
        long key = new SecureRandom().nextLong(1, RESPONSE);
        require(exists(job,"SELECT WHERE pg_try_advisory_lock(?)",key),"permission");
        try
        {
            channel.println("handoff java-backend "+target.project+" production "+target.id+" "+Stream.heads()+" "+key);
            channel.flush();
            for (int i=0; i<600; i++)
            {
                if (held(job,key+RESPONSE,role)) return;
                Thread.sleep(100);
            }
            throw new IllegalStateException("permission");
        }
        finally { require(exists(job,"SELECT WHERE pg_advisory_unlock(?)",key),"permission"); }
    }

    static void receive(Connection runtime) throws Exception
    {
        require(System.console()==null && System.getenv("DATABASE_MIGRATION_CREDENTIAL_FILE")==null
            && "production".equals(required("APP_ENV")) && "auto".equals(required("DATABASE_MIGRATION_MODE")), "permission");
        runtime.setReadOnly(true);
        var pipe = new BufferedReader(new InputStreamReader(System.in));
        String line = pipe.readLine();
        require(line!=null && line.startsWith("handoff "), "permission");
        var target = new DatabaseTarget(runtime);
        target.validate(runtime);
        String prefix = "handoff java-backend "+target.project+" production "+target.id+" "+Stream.heads()+" ";
        require(line.startsWith(prefix),"permission");
        long key = Long.parseLong(line.substring(prefix.length()));
        String owner = scalar(runtime,"SELECT migration_role FROM project_meta.managed_domain WHERE schema_name=?",target.schema);
        require(key>0 && key<RESPONSE && held(runtime,key,owner),"permission");
        require(exists(runtime,"SELECT WHERE pg_try_advisory_lock(?)",key+RESPONSE),"permission");
        try
        {
            require("done".equals(pipe.readLine()) && !held(runtime,key,owner), "permission");
            new DatabaseTarget(runtime).validate(runtime);
        }
        finally { execute(runtime,"SELECT pg_advisory_unlock(?)",key+RESPONSE); }
    }
}

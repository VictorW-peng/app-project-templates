package com.app.startup;

import java.util.Set;

public final class StartupCommand
{
    private StartupCommand() {}

    public static boolean healthy()
    {
        try (var c = DatabaseTarget.connect())
        {
            c.setReadOnly(true);
            checkCurrent(c);
            return FirstAdmin.ready(c, FirstAdmin.channel());
        }
        catch (Exception error) { return false; }
    }

    static void checkCurrent(java.sql.Connection c) throws Exception
    {
        var target = new DatabaseTarget(c);
        if (!"disabled".equals(StartupEnvironment.get("DATABASE_MIGRATION_MODE"))) target.validate(c);
        else
        {
            DatabaseTarget.require(target.registered && target.binding!=null && target.id.equals(target.binding.database_id()),"target");
            for (var plan : Stream.plans()) plan.permissions(c,target.schema,DatabaseTarget.required("DATABASE_USERNAME"),plan.head());
        }
    }

    private static void result(String state)
    {
        if ("1".equals(System.getenv("STARTUP_MACHINE_RESULT"))) System.out.println("startup-v1 "+state);
    }

    private static void reportAdmin(boolean ready)
    {
        System.out.println(ready ? "Database and administrator ready."
            : "Database validated. Administrator pending. Run admin-init.");
        if ("disabled".equals(StartupEnvironment.get("DATABASE_MIGRATION_MODE")))
            result(ready ? "external" : "external-pending");
        else result(ready ? "ready" : "pending");
    }

    public static int run(String action)
    {
        try (var c = DatabaseTarget.connect())
        {
            if ("db-migrate".equals(action))
            {
                DatabaseTarget.require(!"disabled".equals(StartupEnvironment.get("DATABASE_MIGRATION_MODE")), "permission");
                Migration.prepare(c,true,false);
                return 0;
            }
            boolean external = "disabled".equals(StartupEnvironment.get("DATABASE_MIGRATION_MODE"));
            if (external)
            {
                System.out.println("External database management. Version not verified.");
                if ("db-prepare".equals(action) || "db-validate".equals(action))
                {
                    c.setReadOnly(true);
                    checkCurrent(c);
                    reportAdmin(FirstAdmin.ready(c, FirstAdmin.channel()));
                    return 0;
                }
            }
            if ("admin-init".equals(action) || "prepare".equals(action))
            {
                if (!external && "prepare".equals(action)) Migration.prepare(c,false,false);
                FirstAdmin.open(c);
                System.out.println("First administrator and login channel verified.");
                if (external) result("external");
                return 0;
            }
            if ("db-prepare".equals(action))
            {
                Migration.prepare(c,false,false);
                reportAdmin(FirstAdmin.ready(c,FirstAdmin.channel()));
                return 0;
            }
            if ("start".equals(action))
            {
                DatabaseTarget.require(System.getenv("FIRST_ADMIN_FILE")==null,"permission");
                if (!"disabled".equals(StartupEnvironment.get("DATABASE_MIGRATION_MODE")))
                    Migration.prepare(c,false,true);
                c.setReadOnly(true);
                checkCurrent(c);
                DatabaseTarget.require(FirstAdmin.ready(c,FirstAdmin.channel()),"admin");
                return 0;
            }
            c.setReadOnly(true);
            var target = new DatabaseTarget(c);
            if ("db-inspect".equals(action))
            {
                System.out.printf("%s%n项目 %s（%s），数据库 %s，登记状态 %s%n",
                    target.route.display(), target.project, target.environment, target.database,
                    target.registered ? "registered" : "unregistered");
                result(target.registered ? "registered" : "unregistered");
            }
            else if ("db-validate".equals(action))
            {
                target.validate(c);
                reportAdmin(FirstAdmin.ready(c,FirstAdmin.channel()));
            }
            else return 2;
            return 0;
        }
        catch (FirstAdmin.PasswordError error)
        {
            System.err.println("首位管理员尚未开通。" + error.getMessage() + "请使用 admin-init 继续。");
            return 1;
        }
        catch (Exception error)
        {
            String code = error instanceof IllegalStateException && error.getMessage() != null &&
                Set.of("config","target","history","permission","admin").contains(error.getMessage())
                ? error.getMessage() : "execution";
            System.err.println("Database action blocked (" + code + "). Verify the approved target and history. For a pending administrator use admin-init.");
            return 1;
        }
    }
}

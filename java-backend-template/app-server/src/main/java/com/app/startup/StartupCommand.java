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
            if (!"disabled".equals(System.getenv("DATABASE_MIGRATION_MODE"))) new DatabaseTarget(c).validate(c);
            return FirstAdmin.ready(c, FirstAdmin.channel());
        }
        catch (Exception error) { return false; }
    }

    private static void result(String state)
    {
        if ("1".equals(System.getenv("STARTUP_MACHINE_RESULT"))) System.out.println("startup-v1 "+state);
    }

    private static void reportAdmin(boolean ready)
    {
        System.out.println(ready ? "Database and administrator ready."
            : "Database validated. Administrator pending. Run admin-init.");
        result(ready ? "ready" : "pending");
    }

    public static int run(String action)
    {
        try (var c = DatabaseTarget.connect())
        {
            if ("db-handoff".equals(action))
            {
                DatabaseTarget.require("production".equals(System.getenv("APP_ENV"))
                    && "auto".equals(System.getenv("DATABASE_MIGRATION_MODE")), "permission");
                var pipe = System.out;
                System.setOut(System.err);
                Migration.deploy(c,pipe);
                return 0;
            }
            if ("db-receive".equals(action))
            {
                Handoff.receive(c);
                return 0;
            }
            if ("db-migrate".equals(action))
            {
                Migration.deploy(c,null);
                System.out.println("Migration finished and runtime privileges verified.");
                return 0;
            }
            if ("prepare".equals(action) && "disabled".equals(System.getenv("DATABASE_MIGRATION_MODE")))
            {
                c.setReadOnly(true);
                DatabaseTarget.require(FirstAdmin.ready(c,FirstAdmin.channel()), "admin");
                System.out.println("External database management. Version not verified.");
                result("external");
                return 0;
            }
            if ("admin-init".equals(action) || "prepare".equals(action))
            {
                if ("prepare".equals(action)) Migration.prepare(c);
                FirstAdmin.open(c);
                System.out.println("First administrator and login channel verified.");
                return 0;
            }
            if ("db-prepare".equals(action))
            {
                Migration.prepare(c);
                reportAdmin(FirstAdmin.ready(c,FirstAdmin.channel()));
                return 0;
            }
            if ("start".equals(action))
            {
                DatabaseTarget.require(System.getenv("FIRST_ADMIN_FILE") == null
                    && System.getenv("DATABASE_MIGRATION_CREDENTIAL_FILE") == null, "permission");
                if ("disabled".equals(System.getenv("DATABASE_MIGRATION_MODE")))
                    System.out.println("External database management. Version not verified.");
                else if ("production".equals(System.getenv("APP_ENV")))
                {
                    if ("auto".equals(System.getenv("DATABASE_MIGRATION_MODE"))) Handoff.receive(c);
                    else DatabaseTarget.require("validate".equals(System.getenv().getOrDefault("DATABASE_MIGRATION_MODE","validate")), "permission");
                    c.setReadOnly(true);
                    new DatabaseTarget(c).validate(c);
                }
                else Migration.prepare(c);
                c.setReadOnly(true);
                DatabaseTarget.require(FirstAdmin.ready(c,FirstAdmin.channel()),"admin");
                return 0;
            }
            c.setReadOnly(true);
            var target = new DatabaseTarget(c);
            if ("db-inspect".equals(action))
            {
                System.out.printf("Project %s, %s, database %s, server %s:%d, state %s%n",
                    target.project, target.environment, target.database, target.route.server_addr(),
                    target.route.server_port(), target.registered ? "registered" : "unregistered");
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

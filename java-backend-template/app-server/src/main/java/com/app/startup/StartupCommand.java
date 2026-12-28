package com.app.startup;

import java.util.Set;

public final class StartupCommand
{
    private StartupCommand() {}

    public static int run(String action)
    {
        try (var c = DatabaseTarget.connect())
        {
            if ("db-prepare".equals(action))
            {
                Migration.prepare(c);
                System.out.println("Database prepared. Verify the first administrator before starting.");
                return 0;
            }
            c.setReadOnly(true);
            var target = new DatabaseTarget(c);
            if ("db-inspect".equals(action))
            {
                System.out.printf("Project %s, %s, database %s, server %s:%d, state %s%n",
                    target.project, target.environment, target.database, target.route.server_addr(),
                    target.route.server_port(), target.registered ? "registered" : "unregistered");
            }
            else if ("db-validate".equals(action))
            {
                target.validate(c);
                System.out.println("Database validated.");
            }
            else return 2;
            return 0;
        }
        catch (Exception error)
        {
            String code = error instanceof IllegalStateException && error.getMessage() != null &&
                Set.of("config","target","history","permission","admin").contains(error.getMessage())
                ? error.getMessage() : "execution";
            System.err.println("Database action blocked (" + code + "). Verify configuration, target, grants and revision history.");
            return 1;
        }
    }
}

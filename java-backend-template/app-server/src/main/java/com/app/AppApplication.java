package com.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;

/**
 * 启动程序
 * 
 * @author app
 */
@SpringBootApplication(exclude = { DataSourceAutoConfiguration.class })
public class AppApplication
{
    public static void main(String[] args)
    {
        var settings = com.app.startup.StartupEnvironment.load();
        if (args.length == 1 && args[0].equals("--listener"))
        {
            com.app.startup.StartupEnvironment.checkPaths(settings);
            System.out.println(settings.get("SERVER_HOST") + " " + settings.get("SERVER_PORT"));
            return;
        }
        if (args.length == 1 && args[0].startsWith("--startup-action="))
        {
            System.exit(com.app.startup.StartupCommand.run(args[0].substring("--startup-action=".length())));
        }
        if (args.length != 0) throw new IllegalArgumentException("Use APP_ENV and declared settings.");
        if (com.app.startup.StartupCommand.run("start") != 0) System.exit(1);
        var properties = new java.util.HashMap<String, Object>(settings);
        properties.put("spring.profiles.active", settings.get("APP_ENV"));
        properties.put("spring.datasource.druid.master.url", settings.get("APP_JDBC_URL"));
        properties.put("spring.datasource.druid.master.username", settings.get("DATABASE_USERNAME"));
        properties.put("spring.datasource.druid.master.password", settings.get("DATABASE_PASSWORD"));
        var environment = new org.springframework.core.env.StandardEnvironment();
        environment.getPropertySources().addFirst(new org.springframework.core.env.MapPropertySource("startup", properties));
        var application = new SpringApplication(AppApplication.class);
        application.setEnvironment(environment);
        application.run(args);
        System.out.println("(♥◠‿◠)ﾉﾞ  Java Backend Template 启动成功   ლ(´ڡ`ლ)ﾞ  \n" +
                " .-------.       ____     __        \n" +
                " |  _ _   \\      \\   \\   /  /    \n" +
                " | ( ' )  |       \\  _. /  '       \n" +
                " |(_ o _) /        _( )_ .'         \n" +
                " | (_,_).' __  ___(_ o _)'          \n" +
                " |  |\\ \\  |  ||   |(_,_)'         \n" +
                " |  | \\ `'   /|   `-'  /           \n" +
                " |  |  \\    /  \\      /           \n" +
                " ''-'   `'-'    `-..-'              ");
    }
}

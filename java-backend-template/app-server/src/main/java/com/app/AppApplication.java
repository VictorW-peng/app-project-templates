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
        if (args.length == 1 && args[0].startsWith("--startup-action="))
        {
            System.exit(com.app.startup.StartupCommand.run(args[0].substring("--startup-action=".length())));
        }
        if (com.app.startup.StartupCommand.run("start") != 0) System.exit(1);
        SpringApplication.run(AppApplication.class, args);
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

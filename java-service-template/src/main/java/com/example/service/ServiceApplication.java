package com.example.service;

import com.example.service.config.StartupEnvironment;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ServiceApplication {
    public static void main(String[] args) {
        var inputs = StartupEnvironment.load();
        if (args.length == 1 && args[0].equals("--listener")) {
            System.out.println(inputs.get("SERVER_HOST") + " " + inputs.get("SERVER_PORT"));
            return;
        }
        var app = new SpringApplication(ServiceApplication.class);
        app.setDefaultProperties(new java.util.HashMap<>(inputs));
        app.run(args);
    }
}

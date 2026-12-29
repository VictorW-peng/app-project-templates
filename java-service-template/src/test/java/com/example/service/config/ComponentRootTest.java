package com.example.service.config;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ComponentRootTest {
    @Test void sourceLaunchFindsOnlyItsOwnComponent(@TempDir Path parent) throws Exception {
        var root = parent.resolve("component");
        var classes = Files.createDirectories(root.resolve("target/classes"));
        Files.writeString(root.resolve("startup.json"), "{}");
        assertEquals(root, StartupEnvironment.componentRoot(parent, classes));
        assertEquals(root, StartupEnvironment.componentRoot(classes.getParent(), classes));
        assertEquals(parent, StartupEnvironment.componentRoot(parent, root.resolve("app.jar")));
    }
}

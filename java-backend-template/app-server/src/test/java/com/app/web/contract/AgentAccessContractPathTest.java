package com.app.web.contract;

import java.io.IOException;
import java.nio.file.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.assertj.core.api.Assertions.*;

class AgentAccessContractPathTest
{
    @TempDir Path root;

    @Test
    void templateUsesRepositoryStandards() throws IOException
    {
        assertThat(AgentAccessContractTest.vectorsPath(root.resolve("java-backend-template/app-server")))
                .isEqualTo(root.resolve("standards/agent-access-v1.json"));
    }

    @ParameterizedTest
    @ValueSource(strings = {".", "backend", "services/backend", "custom/servers/backend"})
    void generatedProjectUsesItsDeclaredRoot(String projectDir) throws IOException
    {
        Path backend = Files.createDirectories(root.resolve(projectDir).normalize());
        Files.writeString(backend.resolve("application.json"), "{\"project_dir\":\"" + projectDir + "\"}");
        assertThat(AgentAccessContractTest.vectorsPath(backend.resolve("app-server")))
                .isEqualTo(root.resolve("standards/agent-access-v1.json"));
    }

    @Test
    void mismatchedManifestDoesNotSelectAnotherRoot() throws IOException
    {
        Files.writeString(root.resolve("application.json"), "{\"project_dir\":\"../backend\"}");
        assertThatThrownBy(() -> AgentAccessContractTest.vectorsPath(root.resolve("app-server")))
                .isInstanceOf(IOException.class).hasMessageContaining("project_dir");
    }

    @Test
    void missingSampleNeverFallsBackToParentProject() throws IOException
    {
        Path project = Files.createDirectory(root.resolve("standalone"));
        Files.writeString(project.resolve("application.json"), "{\"project_dir\":\".\"}");
        Files.createFile(Files.createDirectory(root.resolve("standards")).resolve("agent-access-v1.json"));
        assertThatThrownBy(() -> Files.readAllBytes(AgentAccessContractTest.vectorsPath(project.resolve("app-server"))))
                .isInstanceOf(NoSuchFileException.class).hasMessageContaining("agent-access-v1.json");
    }
}

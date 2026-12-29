package com.example.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.profiles.active=local")
class LocalApiTest {
    @LocalServerPort
    private int port;

    private HttpResponse<String> get(String path) throws Exception {
        return HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void healthAndReference() throws Exception {
        var headers = get("/health").headers();
        assertThat(headers.firstValue("X-App-Project")).contains("java-service-template");
        assertThat(headers.firstValue("X-App-Env")).contains("local");
        assertThat(headers.firstValue("X-App-Service")).contains("java-service");
        assertThat(get("/health").body()).isEqualTo("{\"status\":\"UP\"}");
        var response = get("/api/example/greeting?name=Ada");
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).isEqualTo("{\"message\":\"Hello, Ada\"}");
        assertThat(get("/v3/api-docs").body()).contains("/api/example/greeting");
    }

    @Test
    void rejectsInvalidInput() throws Exception {
        for (String suffix : new String[] {"", "?name=", "?name=" + "x".repeat(81)}) {
            var response = get("/api/example/greeting" + suffix);
            assertThat(response.statusCode()).isEqualTo(422);
            assertThat(response.body()).isEqualTo("{\"errorCode\":\"INVALID_REQUEST\"}");
        }
    }

    @Test
    void preservesMethodNotAllowedStatusAndHeader() throws Exception {
        var response = HttpClient.newHttpClient().send(HttpRequest.newBuilder(
                URI.create("http://127.0.0.1:" + port + "/health"))
                .POST(HttpRequest.BodyPublishers.noBody()).build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(405);
        assertThat(response.headers().firstValue("Allow").orElse("")).contains("GET");
        assertThat(response.body()).isEqualTo("{\"errorCode\":\"HTTP_ERROR\"}");
    }
}

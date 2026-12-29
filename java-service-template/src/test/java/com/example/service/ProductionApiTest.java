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
        properties = "spring.profiles.active=production")
class ProductionApiTest {
    @LocalServerPort
    private int port;

    @Test
    void exposesHealthWithoutReferenceOrDocumentation() throws Exception {
        var client = HttpClient.newHttpClient();
        for (String path : new String[] {"/health", "/api/example/greeting?name=Ada", "/v3/api-docs"}) {
            var response = client.send(
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(response.headers().firstValue("X-App-Project")).isEmpty();
            assertThat(response.statusCode()).isEqualTo(path.equals("/health") ? 200 : 404);
            assertThat(response.body()).isEqualTo(path.equals("/health")
                    ? "{\"status\":\"UP\"}" : "{\"errorCode\":\"NOT_FOUND\"}");
        }
    }
}

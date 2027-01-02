package com.example.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.service.api.ApiExceptionHandler;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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

    @RestController
    class InputController {
        record Body(@NotBlank String name) { }

        @PostMapping("/api/input")
        void submit(@Valid @RequestBody Body body) { }

        @GetMapping("/api/input/{id}")
        void find(@PathVariable int id, @RequestParam int page) { }
    }

    @Test
    void rejectsMalformedJsonInvalidBodiesAndTypeMismatches() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new InputController())
                .setControllerAdvice(new ApiExceptionHandler())
                .alwaysExpect(status().is(422))
                .alwaysExpect(content().string("{\"errorCode\":\"INVALID_REQUEST\"}"))
                .build();
        for (String body : new String[] {"{", "{\"name\":\"\"}"}) {
            mvc.perform(MockMvcRequestBuilders.post("/api/input")
                    .contentType(MediaType.APPLICATION_JSON).content(body));
        }
        mvc.perform(MockMvcRequestBuilders.get("/api/input/invalid?page=1"));
        mvc.perform(MockMvcRequestBuilders.get("/api/input/1?page=invalid"));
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

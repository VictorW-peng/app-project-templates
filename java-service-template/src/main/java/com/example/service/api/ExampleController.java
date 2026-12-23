package com.example.service.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Local reference only; replace as a whole when implementing real business. */
@Profile("local")
@RestController
public class ExampleController {
    public record GreetingResponse(String message) { }

    @GetMapping("/api/example/greeting")
    public GreetingResponse greeting(@RequestParam @NotBlank @Size(max = 80) String name) {
        return new GreetingResponse("Hello, " + name);
    }
}

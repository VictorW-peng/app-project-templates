package com.example.service.config;

import java.util.Arrays;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Reject accidental activation of an unsupported or mixed environment. */
@Component
public class EnvironmentGuard {
    public EnvironmentGuard(Environment environment) {
        String[] profiles = environment.getActiveProfiles();
        if (profiles.length != 1 || Arrays.stream(profiles)
                .anyMatch(profile -> !profile.equals("local") && !profile.equals("test") && !profile.equals("production"))) {
            throw new IllegalArgumentException("Use exactly one profile: local, test or production");
        }
    }
}

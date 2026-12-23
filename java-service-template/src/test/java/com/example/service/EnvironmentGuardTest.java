package com.example.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.service.config.EnvironmentGuard;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class EnvironmentGuardTest {
    @Test
    void rejectsInvalidOrMixedProfiles() {
        for (String[] profiles : new String[][] {{}, {"staging"}, {"local", "production"}}) {
            var environment = new MockEnvironment();
            environment.setActiveProfiles(profiles);
            assertThatThrownBy(() -> new EnvironmentGuard(environment))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void acceptsAllSupportedProfiles() {
        for (String profile : new String[] {"local", "test", "production"}) {
            var environment = new MockEnvironment();
            environment.setActiveProfiles(profile);
            assertThatCode(() -> new EnvironmentGuard(environment)).doesNotThrowAnyException();
        }
    }
}

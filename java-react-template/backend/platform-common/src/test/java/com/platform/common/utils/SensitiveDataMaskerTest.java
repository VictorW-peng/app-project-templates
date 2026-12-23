package com.platform.common.utils;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.Test;

class SensitiveDataMaskerTest
{
    @Test
    void masksJsonQueryAndBearerSecrets()
    {
        String source = "{\"password\":\"p@ss word\",\"email\":\"user@example.com\"} "
                + "?apiKey=plain-key Authorization=Bearer abc.def.ghi";

        String masked = SensitiveDataMasker.mask(source);

        assertFalse(masked.contains("p@ss word"));
        assertFalse(masked.contains("user@example.com"));
        assertFalse(masked.contains("plain-key"));
        assertFalse(masked.contains("abc.def.ghi"));
        assertTrue(masked.contains("***"));
    }
}

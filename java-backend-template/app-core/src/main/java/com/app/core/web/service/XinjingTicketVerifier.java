package com.app.core.web.service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import com.app.common.config.XinjingSettings;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.*;
import io.jsonwebtoken.Jwts;

@Component
@ConditionalOnProperty(name = "app.xinjing.mode", havingValue = "xinjing")
public class XinjingTicketVerifier
{
    private final XinjingSettings settings;
    private final PublicKey key;
    private final Clock clock;
    private final ObjectMapper json = new ObjectMapper().enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public XinjingTicketVerifier(XinjingSettings settings, Clock clock) throws Exception
    {
        this.settings = settings;
        this.clock = clock;
        if (settings.entryEnabled())
        {
            var pem = Files.readString(Path.of(settings.publicKeyFile())).replace("-----BEGIN PUBLIC KEY-----", "")
                    .replace("-----END PUBLIC KEY-----", "").replaceAll("\\s", "");
            key = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(pem)));
        }
        else key = null;
    }

    public record VerifiedTicket(String subject, String jti, Instant expiresAt)
    {
        @Override public String toString() { return "VerifiedTicket[redacted]"; }
    }

    public String subject(String[] values) throws Exception
    {
        var ticket = verify(values);
        return ticket == null ? null : ticket.subject();
    }

    public VerifiedTicket verify(String[] values) throws Exception
    {
        if (key == null || values == null || values.length != 1 || values[0].length() > 8192) return null;
        String token = values[0];
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3) return null;
        for (var part : parts)
            if (!part.matches("[A-Za-z0-9_-]+")) return null;
        var header = json.readTree(Base64.getUrlDecoder().decode(parts[0]));
        if (!"RS256".equals(header.path("alg").textValue()) || !"xj-app+jwt".equals(header.path("typ").textValue())
                || !settings.kid().equals(header.path("kid").textValue()) || header.has("zip") || header.has("crit"))
            return null;
        Jwts.parser().setSigningKey(key).setClock(() -> Date.from(clock.instant())).parseClaimsJws(token);
        var claims = json.readTree(Base64.getUrlDecoder().decode(parts[1]));
        long now = clock.instant().getEpochSecond();
        var iat = claims.path("iat");
        var exp = claims.path("exp");
        String subject = claims.path("sub").textValue();
        String id = claims.path("jti").textValue();
        if (!"xinjing".equals(claims.path("iss").textValue()) || !settings.audience().equals(claims.path("aud").textValue())
                || !settings.resourceCode().equals(claims.path("resource_code").textValue())
                || !iat.isIntegralNumber() || !iat.canConvertToLong() || iat.longValue() > now
                || !exp.isIntegralNumber() || !exp.canConvertToLong() || exp.longValue() <= now
                || !XinjingSettings.validSubject(subject) || id == null || id.isBlank()
                || !id.equals(id.strip()) || id.indexOf('\0') >= 0
                || id.getBytes(StandardCharsets.UTF_8).length > 512) return null;
        return new VerifiedTicket(subject, id, Instant.ofEpochSecond(exp.longValue()));
    }
}

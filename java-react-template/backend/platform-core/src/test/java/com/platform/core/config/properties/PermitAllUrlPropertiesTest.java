package com.platform.core.config.properties;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.util.pattern.PathPatternParser;

class PermitAllUrlPropertiesTest
{
    @Test
    void preservesHttpMethodForAnonymousMapping()
    {
        PermitAllUrlProperties properties = new PermitAllUrlProperties();

        properties.addPermitAllUrls(mapping(RequestMethod.GET));

        assertThat(properties.getMethodUrls()).containsOnlyKeys(HttpMethod.GET);
        assertThat(properties.getMethodUrls().get(HttpMethod.GET)).containsExactly("/business/order/public/*");
        assertThat(properties.getUrls()).isEmpty();
    }

    @Test
    void treatsMappingWithoutMethodAsAllMethods()
    {
        PermitAllUrlProperties properties = new PermitAllUrlProperties();

        properties.addPermitAllUrls(mapping());

        assertThat(properties.getMethodUrls()).isEmpty();
        assertThat(properties.getUrls()).containsExactly("/business/order/public/*");
    }

    private RequestMappingInfo mapping(RequestMethod... methods)
    {
        RequestMappingInfo.BuilderConfiguration options = new RequestMappingInfo.BuilderConfiguration();
        options.setPatternParser(new PathPatternParser());
        return RequestMappingInfo.paths("/business/order/public/{id}").methods(methods).options(options).build();
    }
}

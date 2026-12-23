package com.platform.web.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.io.ClassPathResource;
import com.platform.PlatformApplication;

class BusinessOpenApiConfigurationTest
{
    @Test
    void applicationScanCoversBusinessWithoutAnAdditionalStartupClass()
    {
        SpringBootApplication application = PlatformApplication.class.getAnnotation(SpringBootApplication.class);
        assertThat(application.scanBasePackages()).isEmpty();
        assertThat(application.scanBasePackageClasses()).isEmpty();
        assertThat("com.platform.business").startsWith(PlatformApplication.class.getPackageName() + ".");
    }

    @Test
    void existingOpenApiGroupIncludesPlatformAndBusinessControllers()
    {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties properties = yaml.getObject();
        assertThat(properties).isNotNull();
        String packages = properties.getProperty("springdoc.group-configs[0].packages-to-scan");
        assertThat(packages).isNotNull();
        assertThat(packages.split("\\s*,\\s*")).contains("com.platform.web.controller", "com.platform.business");
        assertThat(properties.getProperty("springdoc.group-configs[0].paths-to-match")).isEqualTo("/**");
    }
}

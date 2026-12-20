package com.crm.foundation.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;

/** The shipped config must never carry a fallback JWT signing key: the repo is public. */
class JwtSecretConfigTest {

    @Test
    void main_config_takes_the_jwt_secret_from_the_environment_with_no_default() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties props = yaml.getObject();

        assertThat(props).isNotNull();
        assertThat(props.getProperty("foundation.jwt.secret")).isEqualTo("${JWT_SECRET}");
    }
}

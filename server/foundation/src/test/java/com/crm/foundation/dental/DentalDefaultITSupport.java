package com.crm.foundation.dental;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The dental ITs that need only the plugin directory. Spring caches a test context by its
 * {@code @DynamicPropertySource} methods, so every subclass shares one context instead of booting its own.
 */
abstract class DentalDefaultITSupport extends DentalITSupport {

    @DynamicPropertySource
    static void pluginDirectory(DynamicPropertyRegistry registry) {
        registry.add("foundation.plugins.directory", () -> dentalPluginDirectory().toString());
    }
}

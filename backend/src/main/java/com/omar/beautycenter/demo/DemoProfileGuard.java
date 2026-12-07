package com.omar.beautycenter.demo;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
class DemoProfileGuard {
    @Bean
    static BeanFactoryPostProcessor requireDemoProfile(Environment env) {
        return factory -> {
            if (env.containsProperty("DEMO_DB_URL") && !env.matchesProfiles("demo")) {
                throw new IllegalStateException("Set SPRING_PROFILES_ACTIVE=demo for a demo datasource.");
            }
        };
    }
}

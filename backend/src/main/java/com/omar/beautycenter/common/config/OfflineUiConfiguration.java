package com.omar.beautycenter.common.config;

import java.io.IOException;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

@Configuration
@Profile("prod-local")
public class OfflineUiConfiguration implements WebMvcConfigurer {
    // Only browser routes may fall back; never return index.html for API or asset requests.
    public static final String BROWSER_ROUTES =
            "/{section:(?!api$|assets$|error$|actuator$|v3$|webjars$|swagger-ui$)[^.]+}/**";

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler(BROWSER_ROUTES).addResourceLocations("classpath:/static/")
                .resourceChain(false).addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String path, Resource location) throws IOException {
                        return super.getResource(path.contains(".") ? path : "index.html", location);
                    }
                });
    }
}

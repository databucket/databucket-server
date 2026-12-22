package pl.databucket.server.configuration;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.time.Duration;

@Configuration
@EnableJpaRepositories("pl.databucket.server.repository")
public class WebMvcConfiguration implements WebMvcConfigurer {

    @Autowired
    MainPageTransformerInitializer mainPageTransformerInitializer;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // without its own Cache-Control Spring Security sends "no-store", and Firefox (seen in 162) then shows the icon
        // on the tab but doesn't keep it: the bookmarks and shortcuts of Databucket had no icon
        registry.addResourceHandler("/favicon.ico", "/favicon.svg", "/apple-touch-icon.png")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePublic());

        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String resourcePath, Resource location) throws IOException {
                        if (resourcePath.contains("static/"))
                            resourcePath = resourcePath.substring(resourcePath.indexOf("static/"));
                        if (resourcePath.endsWith("favicon.ico"))
                            resourcePath = "/favicon.ico";

                        Resource requestedResource = location.createRelative(resourcePath);
                        if (requestedResource.exists() && requestedResource.isReadable()) {
//                            System.out.println(">>>> 1 >>> resourcePath: " + resourcePath + " >>> location: " + location);
                            return requestedResource;
                        } else if (resourcePath.startsWith("assets/")) {
                            // a file of another version, asked for by a page opened before an upgrade: 404, not the
                            // main page (the frontend then reloads itself)
                            return null;
                        } else {
                            ClassPathResource resource = new ClassPathResource("/static/index.html");
//                            System.out.println(">>>> 2 >>> resourcePath: " + resourcePath + " >>> location: " + location + " >>> exists: " + resource.exists());
                            return resource;
                        }
                    }
                })
                .addTransformer(mainPageTransformerInitializer.initClass());
    }
}
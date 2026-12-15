package pl.databucket.server.configuration

import org.springframework.mock.web.MockServletContext
import org.springframework.web.context.support.StaticWebApplicationContext
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry
import org.springframework.web.servlet.resource.PathResourceResolver
import org.springframework.web.servlet.resource.ResourceHttpRequestHandler
import spock.lang.Specification
import spock.lang.Unroll

class WebMvcConfigurationSpec extends Specification {

    ResourceHttpRequestHandler handler
    PathResourceResolver resolver

    def setup() {
        def servletContext = new MockServletContext()
        def context = new StaticWebApplicationContext(servletContext: servletContext)
        context.refresh()
        def registry = new ResourceHandlerRegistry(context, servletContext)
        new WebMvcConfiguration(mainPageTransformerInitializer: new MainPageTransformerInitializer("/")).addResourceHandlers(registry)
        handler = registry.handlerMapping.urlMap["/**"] as ResourceHttpRequestHandler
        handler.afterPropertiesSet()
        resolver = handler.resourceResolvers.find { it instanceof PathResourceResolver } as PathResourceResolver
    }

    @Unroll
    def "should give the main page for #path: #mainPage"() {
        when:
        def resource = resolver.resolveResource(null, path, handler.locations, null)

        then:
        (resource != null) == mainPage

        where: "a page opened before an upgrade asks for a file of the old version: 404 instead of the main page"
        path                        | mainPage
        "project/1"                 | true
        "management/projects"       | true
        "assets/ProjectsTab-OLD.js" | false
    }
}

package pl.databucket.server.configuration

import org.springframework.core.io.ByteArrayResource
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.mock.web.MockServletContext
import org.springframework.security.web.header.writers.CacheControlHeadersWriter
import org.springframework.web.context.support.StaticWebApplicationContext
import org.springframework.web.servlet.HandlerMapping
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry
import org.springframework.web.servlet.resource.PathResourceResolver
import org.springframework.web.servlet.resource.ResourceHttpRequestHandler
import org.springframework.web.servlet.resource.ResourceResolver
import spock.lang.Specification
import spock.lang.Unroll

class WebMvcConfigurationSpec extends Specification {

    static class Icon extends ByteArrayResource {
        String filename

        Icon() { super([1, 2, 3] as byte[]) }

        @Override
        long lastModified() { 0 }
    }

    ResourceHandlerRegistry registry
    ResourceHttpRequestHandler handler
    PathResourceResolver resolver

    def setup() {
        def servletContext = new MockServletContext()
        def context = new StaticWebApplicationContext(servletContext: servletContext)
        context.refresh()
        registry = new ResourceHandlerRegistry(context, servletContext)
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

    @Unroll
    def "should let the browser keep the icon #path (Firefox stores no icon sent with no-store)"() {
        given: "the static files don't have to be built for this test"
        def iconHandler = registry.handlerMapping.urlMap["/" + path] as ResourceHttpRequestHandler
        iconHandler.resourceResolvers = [Stub(ResourceResolver) {
            resolveResource(*_) >> new Icon(filename: path)
        }]
        iconHandler.afterPropertiesSet()
        def request = new MockHttpServletRequest("GET", "/" + path)
        request.setAttribute(HandlerMapping.PATH_WITHIN_HANDLER_MAPPING_ATTRIBUTE, path)
        def response = new MockHttpServletResponse()

        when:
        iconHandler.handleRequest(request, response)
        new CacheControlHeadersWriter().writeHeaders(request, response)

        then: "Spring Security leaves the header as it is"
        response.status == 200
        response.getHeaders("Cache-Control") == ["max-age=86400, public"]
        !response.containsHeader("Pragma")

        where:
        path << ["favicon.ico", "favicon.svg", "apple-touch-icon.png"]
    }
}

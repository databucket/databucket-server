package pl.databucket.server.configuration;

import jakarta.servlet.http.HttpServletRequest;
import org.apache.commons.io.IOUtils;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.resource.ResourceTransformer;
import org.springframework.web.servlet.resource.ResourceTransformerChain;
import org.springframework.web.servlet.resource.TransformedResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Puts the servlet context path into index.html: for the frontend (span "context-path") and into the links of the
 * page. The frontend is built with the relative base "./" (vite.config.js); the links of index.html become absolute
 * ("./assets/x.js" -> "/ctx/assets/x.js"), because index.html is also served for deep links like /ctx/project/data.
 */
public class MainPageTransformer implements ResourceTransformer {

    private final String contextPath;

    public MainPageTransformer(String contextPath) {
        this.contextPath = contextPath;
    }

    @Override
    public Resource transform(HttpServletRequest request, Resource resource, ResourceTransformerChain transformerChain) throws IOException {
        if ("index.html".equals(resource.getFilename())) {
            String html = IOUtils.toString(resource.getInputStream(), StandardCharsets.UTF_8);
            return new TransformedResource(resource, transform(html).getBytes(StandardCharsets.UTF_8));
        } else
            return resource;
    }

    String transform(String html) {
        String root = contextPath == null || contextPath.equals("/") ? "" : contextPath;
        String info = "<span id=\"context-path\" hidden>" + contextPath + "</span>";
        return html.replace("<body>", "<body>" + info)
                .replace("src=\"./", "src=\"" + root + "/")
                .replace("href=\"./", "href=\"" + root + "/");
    }
}

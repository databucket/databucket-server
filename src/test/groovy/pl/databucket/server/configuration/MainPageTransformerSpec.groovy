package pl.databucket.server.configuration

import spock.lang.Specification
import spock.lang.Unroll

class MainPageTransformerSpec extends Specification {

    // the head of index.html as Vite builds it with base './'
    static final String PAGE = '''<head>
<link rel="icon" href="./favicon.svg" type="image/svg+xml"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/icon?family=Material+Icons">
<script type="module" crossorigin src="./assets/index-1.js"></script>
<link rel="modulepreload" crossorigin href="./assets/chunk-2.js">
<link rel="stylesheet" crossorigin href="./assets/index-3.css">
</head>
<body>
<div id="root"></div>
</body>'''

    @Unroll
    def "should write the context path '#contextPath' into the links of index.html"() {
        when:
        def html = new MainPageTransformer(contextPath).transform(PAGE)

        then:
        html.contains("<body><span id=\"context-path\" hidden>${contextPath}</span>")
        html.contains("href=\"${root}/favicon.svg\"")
        html.contains("src=\"${root}/assets/index-1.js\"")
        html.contains("href=\"${root}/assets/chunk-2.js\"")
        html.contains("href=\"${root}/assets/index-3.css\"")
        html.contains('href="https://fonts.googleapis.com/icon?family=Material+Icons"')
        !html.contains('"./')

        where:
        contextPath | root
        "/"         | ""
        "/test"     | "/test"
        "/a/b"      | "/a/b"
    }
}

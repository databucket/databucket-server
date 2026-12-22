import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Puts public/favicon.svg into index.html itself. Firefox gives an icon to the address shown when the icon is loaded,
// and the app changes the address at once (/ -> /login, a project), so a bookmark of / had no icon; an icon inside the
// page needs no loading.
const inlineFavicon = () => ({
    name: 'inline-favicon',
    transformIndexHtml: {
        order: 'pre',
        handler(html) {
            const link = 'href="/favicon.svg"';
            if (!html.includes(link))
                throw new Error(`index.html has no ${link} to put the icon into`);
            const svg = readFileSync(new URL('./public/favicon.svg', import.meta.url));
            return html.replace(link, `href="data:image/svg+xml;base64,${svg.toString('base64')}"`);
        },
    },
})

export default defineConfig({
    plugins: [react(), inlineFavicon()],
    // relative: the chunks load each other relative to themselves, and the server writes the context path
    // into the links of index.html (MainPageTransformer), so Databucket also works under a non-root path
    base: './',
    build: {
        outDir: 'build',
        // the Gradle build turns it off where lightningcss can't load (Alpine), see build.gradle
        cssMinify: process.env.DATABUCKET_CSS_MINIFY !== 'false',
    },
    server: {
        port: 3000,
        proxy: {
            '/api': {
                target: 'http://localhost:8080',
                changeOrigin: true,
            }
        }
    }
})

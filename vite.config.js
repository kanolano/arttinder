import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // The IIIF image host sits behind Cloudflare and refuses requests that
      // do not carry a same-site Referer, which a browser cannot forge for an
      // <img>. Images therefore have to be fetched server-side. Deploying this
      // app needs an equivalent /iiif proxy in front of it — see the README.
      '/iiif': {
        target: 'https://www.artic.edu',
        changeOrigin: true,
        headers: {
          Referer: 'https://www.artic.edu/',
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
    },
  },
})

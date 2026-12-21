import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const buildVersion = String(Date.now())
const devProxyTarget = process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8000'

const emitVersionJsonPlugin = () => ({
  name: 'emit-version-json',
  transformIndexHtml(html) {
    return html.replace(
      '</head>',
      `    <meta name="app-build-version" content="${buildVersion}" />\n  </head>`,
    )
  },
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ version: buildVersion }),
    })
  },
})

export default defineConfig({
  define: {
    __APP_BUILD_VERSION__: JSON.stringify(buildVersion),
  },
  plugins: [
    react(),
    emitVersionJsonPlugin(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Vaiper Admin',
        short_name: 'VaiperAdmin',
        description: 'Painel de Gestão da Vaiper Shop Rio',
        theme_color: '#0A0A0A',
        background_color: '#0A0A0A',
        display: 'standalone',
        start_url: '/admin/dashboard',
        scope: '/',
        icons: [
          {
            src: 'pwa-64x64.png',
            sizes: '64x64',
            type: 'image/png'
          },
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      injectManifest: {
        // Nunca precacheia index.html nem bundles JS/CSS no SW: F5 sempre busca HTML fresco do Caddy.
        globPatterns: [
          'favicon.*',
          'icons.svg',
          'apple-touch-icon-*.png',
          'pwa-*.png',
          'maskable-icon-*.png',
        ],
      },
      workbox: {
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/uploads\//,
          /^\/assets\//,
          /^\/images\//,
          /^\/sounds\//,
          /^\/version\.json/,
          /^\/docs/,
          /^\/openapi\.json/,
        ],
      }
    })
  ],
  server: {
    proxy: {
      '/api': {
        target: devProxyTarget,
        changeOrigin: true,
      },
      '/uploads': {
        target: devProxyTarget,
        changeOrigin: true,
      },
    },
  },
})

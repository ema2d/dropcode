/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { securityHeaders } from './src/lib/security-headers'

/** Writes dist/_headers (Cloudflare Pages) with a CSP that names this build's API. */
function pagesHeaders(): Plugin {
  let apiUrl = 'http://localhost:8080'
  return {
    name: 'dropcode-pages-headers',
    apply: 'build',
    configResolved(config) {
      apiUrl = config.env.VITE_API_URL ?? apiUrl
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: securityHeaders(apiUrl) })
    },
  }
}

export default defineConfig({
  plugins: [
    pagesHeaders(),
    react(),
    tailwindcss(),
    VitePWA({
      // Own service worker (src/sw.ts) so it can handle the Android "Share to" POST
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'] },
      manifest: {
        name: 'Dropcode',
        short_name: 'Dropcode',
        description: 'Share a file with a 5-character code',
        theme_color: '#f2ede4',
        background_color: '#f2ede4',
        display: 'standalone',
        start_url: '/',
        // PNGs drawn from the logo by `npm run icons` (scripts/make-icons.mjs)
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { files: [{ name: 'file', accept: ['*/*'] }] },
        },
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'admin/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
  },
})

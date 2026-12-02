import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * The admin dashboard runs only on your own computer (npm run admin) and is never built or deployed.
 * Its /api calls go through this dev server's proxy to the real API, so the API needs no CORS
 * rule for it and the page never exists on the internet.
 *
 *   npm run admin                                            -> local backend (http://localhost:8080)
 *   ADMIN_API_URL=https://api.example.com npm run admin      -> production
 */
const target = process.env.ADMIN_API_URL ?? 'http://localhost:8080'

export default defineConfig({
  root: 'admin',
  plugins: [react(), tailwindcss()],
  define: { __ADMIN_API_URL__: JSON.stringify(target) },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    // '/api/' with the slash: a bare '/api' would also catch this app's own api.ts
    proxy: {
      '/api/': {
        target,
        changeOrigin: true,
        // Browsers send Origin on DELETE/POST; the API's CORS list (rightly) does not include this
        // local page. The request is made by this proxy on your machine, not by a website, so drop it.
        configure: (proxy) => proxy.on('proxyReq', (request) => request.removeHeader('origin')),
      },
    },
  },
})

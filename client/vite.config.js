import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'

const __dirname = dirname(fileURLToPath(import.meta.url))

function ga4HtmlPlugin(measurementId, isDev) {
  const validId = /^G-[A-Z0-9]+$/i.test(measurementId || '') ? measurementId : ''
  return {
    name: 'automindz-ga4-html',
    transformIndexHtml(html) {
      if (!validId) return html
      const configOpts = isDev
        ? '{ send_page_view: false, debug_mode: true }'
        : '{ send_page_view: false }'
      const snippet = `
  <!-- Google Analytics 4 (injected via VITE_GA_MEASUREMENT_ID) -->
  <script>
    (function () {
      var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
      var optOut = false;
      try {
        optOut = localStorage.getItem('automindz_analytics_opt_out') === 'true' || localStorage.getItem('cookie_consent') === 'denied';
      } catch (e) {}
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      if (dnt || optOut) {
        window['ga-disable-${validId}'] = true;
        window.gtag('consent', 'default', {
          analytics_storage: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied'
        });
        return;
      }
      if (!window.__ga4Initialized) {
        window.__ga4Initialized = '${validId}';
        if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
          var s = document.createElement('script');
          s.async = true;
          s.src = 'https://www.googletagmanager.com/gtag/js?id=${validId}';
          (document.head || document.documentElement).appendChild(s);
        }
        window.gtag('js', new Date());
        window.gtag('config', '${validId}', ${configOpts});
      }
    })();
  </script>`
      return html.replace(/<head>/i, () => `<head>${snippet}`)
    },
  }
}

export default defineConfig(({ mode }) => {
  const rootEnvDir = resolve(__dirname, '../')
  const env = loadEnv(mode, rootEnvDir, '')
  const gaMeasurementId = (env.VITE_GA_MEASUREMENT_ID || process.env.VITE_GA_MEASUREMENT_ID || '').trim()

  return {
    plugins: [react(), tailwindcss(), ga4HtmlPlugin(gaMeasurementId, mode === 'development')],
    envDir: '../',
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:5000',
        '/t': 'http://localhost:5000',
        '/unsubscribe': 'http://localhost:5000',
      },
    },
    build: {
      target: 'es2022',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'ui-vendor': ['lucide-react', 'react-hot-toast'],
            'sentry-vendor': ['@sentry/react', '@sentry/browser'],
            'chart-vendor': ['recharts'],
            'editor-vendor': [
              '@tiptap/react',
              '@tiptap/starter-kit',
              '@tiptap/extension-link',
              '@tiptap/extension-image',
              '@tiptap/extension-placeholder',
              '@tiptap/extension-color',
              '@tiptap/extension-text-style',
              '@tiptap/extension-text-align',
              '@tiptap/extension-underline',
              '@tiptap/extension-bullet-list',
              '@tiptap/extension-ordered-list',
            ],
            'util-vendor': ['axios', 'date-fns'],
          },
        },
      },
      chunkSizeWarningLimit: 1000,
    },
  }
})

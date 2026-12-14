import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { resolve } from 'path'
import alias from '@rollup/plugin-alias'

// Storybook uses the React renderer, while the application uses Preact as its
// React-compatible runtime. The Preact preset also aliases React imports and
// rewrites JSX, so loading it for Storybook makes React-only dependencies such
// as web-shared-components run against the wrong runtime.
const isStorybook = process.argv.some((argument) => argument.includes('storybook'))

// https://vitejs.dev/config/
export default defineConfig({
  plugins: isStorybook ? [] : [preact()],
  resolve: { alias: { "@catalogs": resolve("packages/common/src/i18n/strings") } },
  root: 'web',
  base: '',
  optimizeDeps: {
    exclude: ['@vector-im/compound-web'],
  },
  build: {
    sourcemap: 'inline',
    outDir: '../public',
    rollupOptions: {
      input: {
        main: resolve('web', 'index.html'),
        oauth: resolve('web', 'oauth.html'),
      },
      plugins: isStorybook
        ? []
        : [
            alias({
              entries: [
                { find: 'react', replacement: 'preact/compat' },
                { find: 'react-dom/test-utils', replacement: 'preact/test-utils' },
                { find: 'react-dom', replacement: 'preact/compat' },
                { find: 'react/jsx-runtime', replacement: 'preact/jsx-runtime' }
              ]
            })
          ]
    },
    emptyOutDir: true,
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern'
      }
    }
  }
})

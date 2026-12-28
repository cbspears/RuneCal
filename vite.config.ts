import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const hosted = process.env.VERCEL === '1'
export default defineConfig({
  base: hosted ? '/' : './',
  define: { __HOSTED__: JSON.stringify(hosted) },
  plugins: [react(), ...(hosted ? [] : [viteSingleFile()])],
  build: {
    target: 'es2022',
    sourcemap: false,
    // Keep the code and dictionary cacheable when the bundled baseline changes.
    rollupOptions: hosted
      ? {
          output: {
            manualChunks(id) {
              if (id.endsWith('/data/mainnet.json')) return 'mainnet'
              if (id.endsWith('/data/words.json')) return 'words'
              if (
                ['react', 'react-dom', 'scheduler'].some((pkg) => id.includes('/node_modules/' + pkg + '/'))
              )
                return 'react'
            },
          },
        }
      : undefined,
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
})

import { etchingHtml } from './server/metadata'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const hosted = process.env.VERCEL === '1'
export default defineConfig({
  base: hosted ? '/' : './',
  define: { __HOSTED__: JSON.stringify(hosted) },
  plugins: [
    react(),
    hosted
      ? {
          name: 'runecal-etching-page',
          apply: 'build',
          enforce: 'post',
          async generateBundle(_, bundle) {
            const shell = bundle['index.html']
            if (shell?.type !== 'asset' || typeof shell.source !== 'string')
              throw new Error('Missing HTML shell')
            const { drawGuideCard } = await import('./server/draw-card')
            this.emitFile({ type: 'asset', fileName: 'etching.png', source: await drawGuideCard() })
            this.emitFile({ type: 'asset', fileName: 'etching.html', source: etchingHtml(shell.source) })
          },
        }
      : viteSingleFile(),
  ],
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

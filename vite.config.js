import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const demo = (file) => fileURLToPath(new URL(`./demo/${file}`, import.meta.url))

// Vite settings: turn on React and Tailwind CSS.
// `npm run demo` (mode "demo") swaps Firebase for fake data in ./demo, so the
// dashboard can be previewed without a Firebase project.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias:
      mode === 'demo'
        ? {
            'firebase/app': demo('firebase-app.js'),
            'firebase/auth': demo('firebase-auth.js'),
            'firebase/firestore': demo('firebase-firestore.js'),
          }
        : {},
  },
  // ONNX Runtime Web loads its .wasm files itself; Vite's pre-bundling would break those paths
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  build: {
    chunkSizeWarningLimit: 1500, // Firebase + Chart.js are big; this hides a harmless warning
  },
}))

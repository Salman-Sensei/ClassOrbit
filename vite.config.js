import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Tailwind v4 runs as a Vite plugin, so there is no tailwind.config.js file.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // The scheduler is plain JavaScript with no browser APIs, so Node is enough.
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
})

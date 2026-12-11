import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base relativa para que funcione en GitHub Pages (/<repo>/) y en cualquier hosting estático
export default defineConfig({
  base: './',
  plugins: [react()],
})

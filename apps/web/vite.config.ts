import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// La dirección desde la que se sirve la app: '/' en Vercel y '/crearticulo/' en
// GitHub Pages (pathrimonio.github.io/crearticulo/). La fija el flujo de Pages.
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: { port: 5173 },
});

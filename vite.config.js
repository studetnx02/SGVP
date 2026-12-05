import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // strictPort: si el 5180 está ocupado, Vite falla en vez de cambiarse de puerto
  // en silencio (si se cambiara, el backend rechazaría las peticiones por CORS).
  server: { port: 5180, strictPort: true }
})

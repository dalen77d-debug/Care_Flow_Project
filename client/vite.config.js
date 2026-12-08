import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Load VITE_API_PROXY from client/.env as well as the shell environment.
// This avoids silently falling back to localhost:5000 when a custom API port is configured.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxy = env.VITE_API_PROXY || 'http://127.0.0.1:5000';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiProxy,
          changeOrigin: true,
        },
      },
    },
  };
});

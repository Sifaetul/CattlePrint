import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PRANISHEBA_DIRECT_URL || 'https://api.central.pranisheba.com.bd';
  const defaultKey = env.PRANISHEBA_API_KEY || '';

  const proxyConfig = {
    '/api/pranisheba': {
      target,
      changeOrigin: true,
      secure: true,
      rewrite: (path) => path.replace(/^\/api\/pranisheba/, ''),
      configure: (proxy) => {
        proxy.on('proxyReq', (proxyReq, req) => {
          if (!req.headers['x-api-key'] && defaultKey) {
            proxyReq.setHeader('X-API-Key', defaultKey);
          }
        });
        proxy.on('proxyRes', (proxyRes) => {
          proxyRes.headers['access-control-allow-origin'] = '*';
          proxyRes.headers['access-control-expose-headers'] = 'x-sandbox, x-request-id';
        });
      },
    },
  };

  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true,
      proxy: proxyConfig,
    },
    preview: {
      port: 4173,
      host: true,
      proxy: proxyConfig,
    },
  };
});

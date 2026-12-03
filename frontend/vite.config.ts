import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.TASKFLOW_API_TARGET || 'http://localhost:8080';
  const proxy = Object.fromEntries(['/api', '/actuator', '/swagger-ui', '/v3/api-docs'].map(path => [path, { target, changeOrigin: false }]));
  return { plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy }, test: {
    environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], restoreMocks: true,
  } };
});

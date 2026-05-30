import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/typing-frontier-web/' : '/',
  plugins: [react()],
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
  },
}));

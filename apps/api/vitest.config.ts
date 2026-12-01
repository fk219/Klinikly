import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        'src/seed/**',
        'src/server.ts',
        'src/db/client.ts'
      ],
      thresholds: {
        lines: 70,
        functions: 75,
        branches: 48,
        statements: 70
      }
    }
  }
});

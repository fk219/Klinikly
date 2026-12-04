import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    hookTimeout: 120_000,
    testTimeout: 60_000,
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
        lines: 80,
        functions: 70,
        branches: 55,
        statements: 80
      }
    }
  }
});

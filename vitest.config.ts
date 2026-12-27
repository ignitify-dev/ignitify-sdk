import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The examples import the package by its public name; here that name is the source.
  // The longer name is first: an alias also matches what is below its name.
  resolve: {
    alias: {
      '@ignitify/sdk/deploy': fileURLToPath(new URL('./src/deploy/index.ts', import.meta.url)),
      '@ignitify/sdk': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    // An example makes its client when it is loaded.
    env: { IGNITIFY_API_KEY: 'test-key' },
    restoreMocks: true,
    unstubGlobals: true,
  },
});

import { defineConfig } from 'tsup';

// Bundles the API into dist/. The shared workspace is bundled in (it is TypeScript source);
// npm packages stay external and are installed on the server.
export default defineConfig({
  entry: { server: 'src/server.ts', serverless: 'src/serverless.ts' },
  format: 'esm',
  target: 'node20',
  platform: 'node',
  sourcemap: true,
  clean: true,
  noExternal: ['@geekos/shared'],
});

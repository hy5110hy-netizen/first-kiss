import { defineConfig, loadEnv } from 'vite';
import fs from 'node:fs';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const live = loadEnv(mode, process.cwd()).VITE_SEORIN_LIVE2D === '1';
  const core = live ? fs.readFileSync('node_modules/live2dcubismcore/live2dcubismcore.min.js', 'utf8') : '';
  return {
    base: './',
    plugins: [
      { name: 'optional-cubism-core', transformIndexHtml: (html: string) => html.replace('<!--CORE-->', () => live ? `<script>${core}</script>` : '') },
      viteSingleFile({ removeViteModuleLoader: true }),
    ],
    build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 },
  };
});

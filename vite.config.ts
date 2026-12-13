import { defineConfig } from 'vite';
import fs from 'fs';
import { viteSingleFile } from 'vite-plugin-singlefile';
const core = fs.readFileSync('node_modules/live2dcubismcore/live2dcubismcore.min.js', 'utf8');
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.moc3'],
  plugins: [
    { name: 'inline-cubism-core', transformIndexHtml: (html) => html.replace('<!--CORE-->', () => `<script>${core}</script>`) },
    viteSingleFile({ removeViteModuleLoader: true }),
  ],
  build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 },
});

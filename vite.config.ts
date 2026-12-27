import { defineConfig, loadEnv } from 'vite';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Paths relative to this file, so the build works from any working directory.
const dir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  // Live2D is the default. VITE_SEORIN_LIVE2D=0 (npm run build:coderig) builds the PixiJS code rig.
  const live = loadEnv(mode, dir).VITE_SEORIN_LIVE2D !== '0';
  const core = live ? fs.readFileSync(`${dir}node_modules/live2dcubismcore/live2dcubismcore.min.js`, 'utf8') : '';
  return {
    base: './',
    plugins: [
      { name: 'optional-cubism-core', transformIndexHtml: (html: string) => html.replace('<!--CORE-->', () => live ? `<script>${core}</script>` : '') },
      viteSingleFile({ removeViteModuleLoader: true }),
    ],
    // 한 파일로 묶는 플러그인은 페이지를 하나씩만 받으므로 AR 시제품은 따로 한 번 더 빌드한다.
    build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, ...(mode === 'ar' ? { rollupOptions: { input: `${dir}ar.html` }, emptyOutDir: false, copyPublicDir: false } : {}) },
  };
});

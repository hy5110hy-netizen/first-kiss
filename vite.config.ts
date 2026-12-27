import {defineConfig} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
// Ship only the artwork imported by this story. Other characters stay in the source tree.
export default defineConfig({
 base:'./',publicDir:false,
 plugins:[viteSingleFile({removeViteModuleLoader:true})],
 build:{assetsInlineLimit:100000000,chunkSizeWarningLimit:18000}
})

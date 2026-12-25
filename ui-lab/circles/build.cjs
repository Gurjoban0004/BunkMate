// Run with Node from the repo root and esbuild 0.28.2 available on NODE_PATH.
// This standalone preview needs no API, account, Expo environment or runtime server.
const esbuild = require('esbuild');
const fs = require('node:fs');
const out = esbuild.buildSync({
    entryPoints: ['ui-lab/circles/main.jsx'],
    bundle: true, write: false, outfile: 'app.js', platform: 'browser', jsx: 'automatic',
    alias: { 'react-native': 'react-native-web' },
    loader: { '.png': 'dataurl', '.js': 'jsx' },
    resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
    mainFields: ['browser', 'module', 'main'],
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.EXPO_PUBLIC_CIRCLES_ENABLED': '"false"', __DEV__: 'false' },
    minify: true,
});
const content = ext => out.outputFiles.find(f => f.path.endsWith(ext)).text;
fs.mkdirSync('ui-lab/circles/dist', { recursive: true });
fs.writeFileSync('ui-lab/circles/dist/Presence-Preview.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Presence · Circles preview</title><style>${content('.css')}
main { height:100%; position:relative; display:flex; flex-direction:column; overflow:hidden; }
@media (min-width:560px) {
 html:root { --ios-safe-bottom:34px }
 html body {background:#e7e6e1;}
 html body #root {margin:auto; max-width:390px; height:min(844px, 96dvh); border-radius:38px; box-shadow:0 0 0 6px #262629,0 15px 60px #14141427}
 main::after {position:absolute; content:""; bottom:9px; background:currentColor; width:124px; height:5px; border-radius:4px; align-self:center; pointer-events:none}
}
</style></head><body><div id="root"></div><script>${content('.js').replaceAll('</script','<\\/script')}</script></body></html>`)

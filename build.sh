#!/bin/bash
set -e

npx expo export -p web

# Rename app shell
mv dist/index.html dist/app.html

# App shell head: PWA manifest + iOS meta tags, a real description, and noindex
# (the app needs an account; the landing page is what search engines should see).
node -e "
const fs = require('fs');
const f = 'dist/app.html';
let html = fs.readFileSync(f, 'utf8');
html = html.replace(/<meta name=\"description\" content=\"[^\"]*\">/, '<meta name=\"description\" content=\"Presence — your attendance, exactly as your college records it, and what it lets you skip.\">');
html = html.replace(/<meta name=\"viewport\" content=\"[^\"]*\"\s*\/?\s*>/, '<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />');
html = html.replace('<link rel=\"icon\" href=\"/favicon.ico\" /></head>',
  '<link rel=\"icon\" href=\"/favicon.ico\" /><link rel=\"manifest\" href=\"/manifest.json\" /><link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\" /><link rel=\"canonical\" href=\"https://presence.runs-on.dev/app\" /><meta name=\"robots\" content=\"noindex\" /><meta name=\"apple-mobile-web-app-capable\" content=\"yes\" /><meta name=\"mobile-web-app-capable\" content=\"yes\" /><meta name=\"apple-mobile-web-app-status-bar-style\" content=\"default\" /><meta name=\"apple-mobile-web-app-title\" content=\"Presence\" /></head>');
fs.writeFileSync(f, html);
console.log('App shell head updated');
"

# Social share image: the app icon (square) until a 1200x630 card is designed.
cp assets/icon.png dist/og-image.png

# Copy landing page over dist
cp -r web-landing/* dist/

# Vercel Web Analytics — Vercel serves this script itself on deploy, so there is
# no package to install and nothing to configure in code. Injected at build time
# rather than committed into the HTML so local dev does not 404 on it.
# Requires Web Analytics to be enabled for the project in the Vercel dashboard.
node -e "
const fs = require('fs');
const tag = '<script defer src=\"/_vercel/insights/script.js\"></script>';
for (const f of ['dist/app.html', 'dist/index.html']) {
  if (!fs.existsSync(f)) continue;
  const html = fs.readFileSync(f, 'utf8');
  if (html.includes('/_vercel/insights/script.js')) continue;
  if (!html.includes('</head>')) { console.warn('No </head> in ' + f + ' — analytics not injected'); continue; }
  fs.writeFileSync(f, html.replace('</head>', tag + '</head>'));
  console.log('Vercel Analytics injected into ' + f);
}
"

# The APK is NOT deployed with the site. Vercel shaped the download to
# ~300 KB/s, which made it stall on phones. /releases/presence-latest.apk is a
# redirect (see vercel.json) to the GitHub Releases asset instead.
rm -rf dist/releases


# Version the offline shell together with the CSS and JS it actually uses.
# The first page load isn't controlled by the service worker yet.
node <<'NODE'
const fs = require('node:fs');
const root = 'dist/_expo/static';
const files = fs.readdirSync(root, {recursive:true}).filter(f => /\.(js|css)$/.test(f))
    .map(f => '/_expo/static/' + f.replaceAll('\\','/')).sort();
if (!files.some(f=>f.endsWith('.js'))) throw Error('Missing app assets');
const version = require('node:crypto').createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,16);
const worker = fs.readFileSync('dist/sw.js','utf8')
    .replace('presence-v7', 'presence-v7-' + version)
    .replace('const STATIC_ASSETS = [', 'const STATIC_ASSETS = [...' + JSON.stringify(files) + ',');
fs.writeFileSync('dist/sw.js',worker);
NODE

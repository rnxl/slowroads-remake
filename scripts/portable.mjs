import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Optional path allows use of an existing local esbuild installation.
const bundler=process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : 'esbuild';
const {build}=await import(bundler);
const result=await build({entryPoints:['dist/game.js'],bundle:true,write:false,format:'iife',minify:true,target:'es2020',legalComments:'eof'});
let bundle=result.outputFiles[0].text;
for(const file of await readdir('dist/assets')){
  if(!/\.(jpg|png|webp)$/.test(file))continue;
  const mime=file.endsWith('.jpg')?'jpeg':file.split('.').pop();
  const data=(await readFile(`dist/assets/${file}`)).toString('base64');
  bundle=bundle.replaceAll(`./assets/${file}`,`data:image/${mime};base64,${data}`);
}
let css=await readFile('dist/style.css','utf8');
for(const font of ['sono','space']){
  const data=(await readFile(`dist/fonts/${font}.woff2`)).toString('base64');
  css=css.replace(`./fonts/${font}.woff2`,`data:font/woff2;base64,${data}`);
}
let html=await readFile('dist/index.html','utf8');
html=html.replace('<link rel="stylesheet" href="./style.css">',()=>`<style>${css}</style>`);
const icon=(await readFile('dist/icon.svg')).toString('base64');
html=html.replace('href="./icon.svg"',`href="data:image/svg+xml;base64,${icon}"`);
html=html.replace('<script type="module" src="./game.js"></script>',()=>`<script>${bundle.replace(/<\/script/gi,'<\\/script')}</script>`);
for(const file of ['dist/vendor/THREE-LICENSE.txt','dist/vendor/CANNON-LICENSE.txt','dist/fonts/SONO-LICENSE.txt','dist/fonts/SPACE-LICENSE.txt','dist/assets/LICENSE.txt','dist/assets/provenance.json']){
  html+=`\n<!--\n${file}\n${(await readFile(file,'utf8')).replace(/-->/g,'-- >')}\n-->`;
}
await writeFile('Play.html',html);
console.log(`Created Play.html (${Buffer.byteLength(html)} bytes); no server or network dependencies required for gameplay.`);

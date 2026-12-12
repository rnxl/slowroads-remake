import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const html=await readFile('Play.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(scripts.length!==1)throw new Error(`Expected one bundled script, found ${scripts.length}`);
if(/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(html))throw new Error('Portable file still references external source files');
if(/url\(['"]?\.\//i.test(html))throw new Error('Portable file still references a local font or style asset');
if(scripts[0][1].includes('./assets/'))throw new Error('Portable script still references a local texture asset');
const result=spawnSync(process.execPath,['--check','--input-type=commonjs'],{input:scripts[0][1],encoding:'utf8'});
if(result.error)throw result.error;
if(result.status!==0){console.error(result.stderr);process.exit(result.status||1);}
console.log('Portable artifact: JavaScript syntax passed; renderer, fonts and styles are inlined.');

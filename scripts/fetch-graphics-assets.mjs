import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const selections=[
 ['aerial_grass_rock','Diffuse','terrain-macro.jpg'],
 ['grass_ground','Diffuse','grass-color.jpg'],
 ['grass_ground','nor_gl','grass-normal.jpg'],
 ['asphalt_02','Diffuse','asphalt-color.jpg'],
 ['asphalt_02','nor_gl','asphalt-normal.jpg'],
 ['asphalt_02','Rough','asphalt-roughness.jpg'],
 ['bark_brown_02','Diffuse','bark-color.jpg']
];
await mkdir('dist/assets',{recursive:true});
const metadata=new Map(await Promise.all([...new Set(selections.map(s=>s[0]))].map(async id=>{
 const response=await fetch(`https://api.polyhaven.com/files/${id}`);if(!response.ok)throw new Error(`Metadata ${id}: ${response.status}`);return [id,await response.json()];
})));
const assets=await Promise.all(selections.map(async([id,map,file])=>{
 const entry=metadata.get(id)[map]['1k'].jpg;
 const response=await fetch(entry.url);if(!response.ok)throw new Error(`Asset ${file}: ${response.status}`);
 const bytes=Buffer.from(await response.arrayBuffer());await writeFile(`dist/assets/${file}`,bytes);
 return {file,asset:id,map,resolution:'1k',source:`https://polyhaven.com/a/${id}`,url:entry.url,license:'CC0-1.0',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}));
await writeFile('dist/assets/provenance.json',JSON.stringify({license:'https://polyhaven.com/license',assets},null,2));
await writeFile('dist/assets/LICENSE.txt','Poly Haven surface textures are released under CC0 1.0 Universal.\nhttps://polyhaven.com/license\nhttps://creativecommons.org/publicdomain/zero/1.0/\n\nAuthors and sources:\nAerial Grass Rock — Rob Tuytel\nGrass Ground — Charlotte Baglioni\nAsphalt 02 — Rob Tuytel\nBark Brown 02 — Rob Tuytel\n\nSee provenance.json for exact source URLs, sizes and SHA256 digests.\n');
console.log(JSON.stringify(assets.map(({file,bytes})=>({file,bytes})),null,2));

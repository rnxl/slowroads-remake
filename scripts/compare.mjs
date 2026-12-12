import { readFile, writeFile, mkdir } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const base='.reanimate/slowroads';
const reference=jpeg.decode(await readFile(`${base}/reference-game.jpg`),{useTArray:true});
const reports=[];
for(let round=1;round<=5;round++){
  let clone;try{clone=jpeg.decode(await readFile(`${base}/round-${round}/clone.jpg`),{useTArray:true});}catch{continue;}
  if(reference.width!==clone.width||reference.height!==clone.height){reports.push({round,error:`Incompatible viewport ${clone.width}×${clone.height}; reference ${reference.width}×${reference.height}`});continue;}
  const{width,height}=reference,diff=new PNG({width,height});
  const count=pixelmatch(reference.data,clone.data,diff.data,width,height,{threshold:.1,includeAA:false});
  const mismatch=count/(width*height)*100;
  const out=`${base}/round-${round}`;await mkdir(out,{recursive:true});await writeFile(`${out}/diff.png`,PNG.sync.write(diff));
  const w=720,h=Math.round(height*w/width),sheet=new PNG({width:w*3,height:h});
  for(let panel=0;panel<3;panel++){const source=[reference,clone,diff][panel];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const from=(Math.floor(y*height/h)*width+Math.floor(x*width/w))*4,to=(y*sheet.width+panel*w+x)*4;for(let k=0;k<4;k++)sheet.data[to+k]=source.data[from+k];}}
  await writeFile(`${out}/comparison.png`,PNG.sync.write(sheet));reports.push({round,width,height,pixelsDifferent:count,mismatchPercent:Number(mismatch.toFixed(2)),thresholdPercent:2,result:mismatch<=2?'pass':'fail'});
}
await writeFile(`${base}/comparison-report.json`,JSON.stringify({method:'Fixed-seed, stationary gameplay at the same requested 1440×900 viewport (1432×900 captured pixels); pixelmatch threshold 0.1, antialias pixels excluded. JPEG capture adds a compression noise floor. This measures static appearance, not motion or physics equivalence.',reports},null,2));
console.log(JSON.stringify(reports,null,2));

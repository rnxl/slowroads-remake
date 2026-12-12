import {readFile,writeFile} from 'node:fs/promises';
import jpeg from 'jpeg-js';
import {PNG} from 'pngjs';
const before=jpeg.decode(await readFile('.reanimate/slowroads/round-5/clone.jpg'),{useTArray:true});
const after=jpeg.decode(await readFile('.graphics/evidence/day-final.jpg'),{useTArray:true});
if(before.height!==after.height||Math.abs(before.width-after.width)>16)throw Error('Before/after capture sizes are incompatible');
const width=Math.min(before.width,after.width);
const result=new PNG({width:width*2,height:before.height});
for(let y=0;y<before.height;y++){
  result.data.set(before.data.subarray(y*before.width*4,(y*before.width+width)*4),y*result.width*4);
  result.data.set(after.data.subarray(y*after.width*4,(y*after.width+width)*4),(y*result.width+width)*4);
}
await writeFile('.graphics/evidence/before-after.png',PNG.sync.write(result));
console.log(`Before/after sheet: ${result.width}×${result.height}; common ${width}×${result.height} crop, original build left, upgraded build right.`);

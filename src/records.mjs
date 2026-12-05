import {elevation,faces,supporting} from './terrain.mjs';
import {number} from './assessment.mjs';
export const width=40, height=20;
export function terrainPixels(station) {
  const mesh=faces(station), data=new Uint8ClampedArray(width*height*4);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const p=[2*(x+.5)/width,(y+.5)/height], z=elevation(supporting(mesh,p),p);
    if (z===null) continue;
    const tint=Math.round(24*z);
    data.set([Math.min(255,16+tint),Math.min(255,39+tint),Math.min(255,25+tint),255],4*(y*width+x));
  }
  return data;
}

export const profileHeader='leg,face,x0,y0,x1,y1,station0,station1,z0,z1,signed_grade';
const header=profileHeader;
export function profileCSV({segments}) {
  const rows=segments.map(s=>[s.leg,s.face ?? '',...s.first.map(number),...s.last.map(number),number(s.start),number(s.end),...([s.z0,s.z1,s.grade].map(x=>x===null?'':number(x)))].join(','));
  return [header,...rows].join('\n')+'\n';
}

export function comparePixels(expected,actual) {
  return actual!==null && expected.length===actual.length && expected.every((n,i)=>actual[i]===n);
}

export function compareCSV(expected,actual) {
  if (typeof actual!=='string') return false;
  const canonical=text=>text.replace(/\r\n/g,'\n').replace(/\n$/,'');
  return canonical(expected)===canonical(actual);
}

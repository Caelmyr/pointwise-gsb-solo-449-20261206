import {elevation,faces,isPoint,supporting,weights} from './terrain.mjs';
const epsilon=1e-9;
const interpolate=(from,to,t)=>from.map((v,i)=>v+t*(to[i]-v));

export function faceCuts(ground,from,to) {
  const cut=[0,1];
  for (const face of ground) {
    const a=weights(face,from), b=weights(face,to);
    for (let i=0;i<3;i++) {
      const delta=b[i]-a[i];
      if (Math.abs(delta)<epsilon) continue;
      const t=-a[i]/delta;
      if (t>epsilon && t<1-epsilon && weights(face,interpolate(from,to,t)).every(w=>w>=-epsilon)) cut.push(t);
    }
  }
  return cut.sort((a,b)=>a-b).filter((value,i,sorted)=>i===0 || value-sorted[i-1]>epsilon);
}

export function traverse(station,points) {
  if (!points.every(isPoint)) throw new Error('Mark points within the survey');
  const ground=faces(station), segments=[];
  let distance=0;
  for (let i=1;i<points.length;i++) {
    const [from,to]=points.slice(i-1,i+1);
    const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
    if (length<epsilon) continue;
    const cuts=faceCuts(ground,from,to);
    for (let j=1;j<cuts.length;j++) {
      const a=cuts[j-1], b=cuts[j];
      const first=interpolate(from,to,a), last=interpolate(from,to,b);
      const face=supporting(ground,interpolate(from,to,(a+b)/2));
      const z0=elevation(face,first), z1=elevation(face,last);
      segments.push({leg:i,face:face?.name ?? null,first,last,start:distance+a*length,end:distance+b*length,z0,z1,grade:face ? (z1-z0)/((b-a)*length) : null});
    }
    distance+=length;
  }
  return {segments,distance};
}

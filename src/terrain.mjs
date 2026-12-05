const coordinates = [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]];
const fixtures = {
  'Saddle survey': {heights:[9,4,5,0,8,3], flips:[false,false]},
  'Reverse survey': {heights:[9,4,5,0,8,3], flips:[true,false]},
  'Missing south-west': {heights:[9,4,5,null,8,3], flips:[false,false]},
  'Zero survey': {heights:[0,0,0,0,0,0], flips:[false,false]},
};
export const surveyNames = Object.keys(fixtures);
export const contains = ([x,y]) => x>=0 && x<=2 && y>=0 && y<=1;
export const isPoint = p => Array.isArray(p) && p.length===2 && p.every(Number.isFinite) && contains(p);

export function survey(name) {
  if (!surveyNames.includes(name)) throw new Error('Unknown survey');
  return {name, heights:[...fixtures[name].heights], flips:[...fixtures[name].flips]};
}

export function faces({heights,flips}) {
  return flips.flatMap((flip,c) => {
    const [a,b,d,e]=[c,c+1,c+3,c+4];
    const pairs=flip?[[a,b,d],[b,e,d]]:[[a,b,e],[a,e,d]];
    return pairs.map((ids,i)=>({name:`${c+1}${i?'B':'A'}`, vertices:ids.map(j=>[...coordinates[j],heights[j]]), supported:ids.every(j=>heights[j]!==null)}));
  });
}

export function weights(face,[x,y]) {
  const [[ax,ay],[bx,by],[cx,cy]]=face.vertices;
  const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  const a=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det;
  const b=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det;
  return [a,b,1-a-b];
}

export function supporting(ground,point) {
  return ground.find(face=>face.supported && weights(face,point).every(w=>w>=-1e-9));
}

export function elevation(face,point) {
  if (!face?.supported) return null;
  return weights(face,point).reduce((sum,w,i)=>sum+w*face.vertices[i][2],0);
}

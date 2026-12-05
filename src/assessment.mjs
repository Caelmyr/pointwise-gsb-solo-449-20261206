export const allowed={floor:3,peak:8.5};

export function assess({segments,distance},{floor,peak}=allowed) {
  if (!Number.isFinite(floor) || !Number.isFinite(peak) || peak<0) throw new Error('Use a finite elevation and a non-negative grade');
  const known=segments.filter(s=>s.face);
  const minimum=known.length ? Math.min(...known.flatMap(s=>[s.z0,s.z1])) : null;
  const maximum=known.length ? Math.max(...known.map(s=>Math.abs(s.grade))) : null;
  const support=known.reduce((sum,s)=>sum+s.end-s.start,0);
  const complete=segments.length>0 && known.length===segments.length;
  const outcome=!segments.length?'Mark a line':!complete?'Evidence gap':minimum<floor-1e-9?'Below elevation floor':maximum>peak+1e-9?'Grade exceeds limit':'Within both limits';
  return {distance,minimum,maximum,support,complete,outcome};
}
export const number = value => value===null?'—':(Math.abs(value)<.0000005?0:value).toFixed(6);

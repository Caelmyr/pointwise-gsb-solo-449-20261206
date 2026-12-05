import {surveyNames} from './terrain.mjs';
import {traverse} from './traverse.mjs';
import {assess,number} from './assessment.mjs';
import {terrainPixels,profileCSV,width,height,comparePixels,compareCSV} from './records.mjs';
import {openSurvey,addMark,toggleDiagonal,saveSurvey,resumeSurvey} from './journal.mjs';
import {fromMap,toMark,mapPoint,displayPair,profileScale,displaySections} from './map.mjs';

const $=id=>document.getElementById(id);
let draft=openSurvey(surveyNames[0]);
let originals={png:null,csv:null};
let result;
const on=(id,event,action)=>$(id).addEventListener(event,async e=>{
  try { await action(e); } catch(err) { $('audit').textContent=err.message; }
});
function filename(artifact) { return `saddle-traverse-${artifact}`; }
function download(name,blob) {
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=filename(name); a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function canvas(w,h) { const el=document.createElement('canvas'); el.width=w; el.height=h; return el; }
function terrainCanvas() {
  const el=canvas(width,height);
  el.getContext('2d').putImageData(new ImageData(terrainPixels(draft.station),width,height),0,0);
  return el;
}
async function readPng(file) {
  const picture=await createImageBitmap(file);
  try {
    if (picture.width!==width||picture.height!==height) return new Uint8Array();
    const context=canvas(width,height).getContext('2d');
    context.drawImage(picture,0,0);
    return context.getImageData(0,0,width,height).data;
  } finally { picture.close(); }
}
function audit() {
  if (originals.png===null&&originals.csv===null) { $('audit').textContent=''; return; }
  const png=originals.png===null?'awaiting file':comparePixels(terrainPixels(draft.station),originals.png)?'matches':'differs';
  const csv=originals.csv===null?'awaiting file':compareCSV(profileCSV(result),originals.csv)?'matches':'differs';
  $('audit').textContent=`Terrain ${png}. Profile ${csv}.`;
}
function renderMap() {
  const ground=displaySections(draft.station);
  const triangles=ground.map(face=>`<polygon points="${face.vertices.map(mapPoint).join(' ')}" fill="${face.supported?'transparent':'url(#missing)'}" stroke="#48614c" stroke-width="1.2"/>`).join('');
  const locations=draft.station.heights.map((z,j)=>{const [x,y]=fromMap([j%3,Math.floor(j/3)]);return `<circle cx="${x}" cy="${y}" r="5" fill="#173d2a"/><text x="${x+(j%3===2?-12:9)}" y="${y+(j<3?-7:15)}" fill="#12251b" font-size="12" text-anchor="${j%3===2?'end':'start'}">${z??'Missing'}</text>`;}).join('');
  const marks=draft.points.map((p,i)=>{const [x,y]=fromMap(p);return `<circle cx="${x}" cy="${y}" r="7" fill="#ffe6a2" stroke="#7b391b"/><text x="${x}" y="${y+3}" text-anchor="middle" font-size="9" fill="#693719">${i+1}</text>`;}).join('');
  $('map').innerHTML=`<defs><pattern id="missing" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0" stroke="#9aafa0" /></pattern></defs><image x="20" y="22" width="400" height="200" style="image-rendering:pixelated" href="${terrainCanvas().toDataURL()}"/>${triangles}${locations}<polyline points="${draft.points.map(mapPoint).join(' ')}" fill="none" stroke="#ffe6a2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${marks}`;
}
function renderProfile() {
  const {px,py}=profileScale(result.distance);
  const line=result.segments.filter(s=>s.face).map(s=>`<path d="M${px(s.start)} ${py(s.z0)}L${px(s.end)} ${py(s.z1)}" stroke="#28583b" stroke-width="3"/>`).join('');
  const missing=result.segments.filter(s=>!s.face).map(s=>`<path d="M${px(s.start)} 125H${px(s.end)}" stroke="#a44d2f" stroke-width="4" stroke-dasharray="5 3"/>`).join('');
  $('profile').innerHTML=`<path d="M20 10V130H420" stroke="#809484" fill="none"/>${line}${missing}`;
  $('segments').innerHTML=result.segments.map(s=>`<tr>${[s.face??'Gap',number(s.start),number(s.end),number(s.z0),number(s.z1),number(s.grade)].map(value=>`<td>${value}</td>`).join('')}</tr>`).join('');
}
function render() {
  result=traverse(draft.station,draft.points);
  const state=assess(result,draft.limits);
  $('survey').value=draft.station.name; $('floor').value=draft.limits.floor; $('peak').value=draft.limits.peak;
  $('points').textContent=draft.points.length?draft.points.map((p,i)=>`${i+1} (${displayPair(p)})`).join('  ·  '):'No route marks';
  $('outcome').textContent=state.outcome;
  $('summary').innerHTML=[['Distance',state.distance],['Minimum elevation',state.minimum],['Peak absolute grade',state.maximum],['Supported distance',state.support]].map(([label,value])=>`<dt>${label}</dt><dd>${number(value)}</dd>`).join('');
  $('csv').disabled=!result.segments.length; $('undo').disabled=!draft.points.length;
  renderMap(); renderProfile(); audit();
}
function mark(p) { addMark(draft,p); render(); }
for (const name of surveyNames) $('survey').add(new Option(name,name));
on('survey','change',e=>{draft=openSurvey(e.target.value);render();});
on('flip-west','click',()=>{toggleDiagonal(draft,0);render();});
on('flip-east','click',()=>{toggleDiagonal(draft,1);render();});
on('mark','click',()=>mark([$('x').valueAsNumber,$('y').valueAsNumber]));
on('undo','click',()=>{draft.points.pop();render();});
on('map','click',event=>{
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('map').getScreenCTM().inverse());
  mark(toMark([p.x,p.y]));
});
for (const name of ['floor','peak']) on(name,'change',e=>{
  const limits={...draft.limits,[name]:e.target.valueAsNumber};
  assess(result,limits); draft.limits=limits; render();
});
on('png','click',()=>terrainCanvas().toBlob(blob=>download('terrain.png',blob)));
on('csv','click',()=>download('profile.csv',new Blob([profileCSV(result)],{type:'text/csv'})));
on('save','click',()=>download('survey.json',new Blob([saveSurvey(draft)],{type:'application/json'})));
on('open','change',async e=>{const file=e.target.files[0]; e.target.value=''; if (file) {draft=resumeSurvey(await file.text());render();}});
on('check-png','change',async e=>{const file=e.target.files[0]; originals.png=file?await readPng(file):null;audit();});
on('check-csv','change',async e=>{const file=e.target.files[0]; originals.csv=file?await file.text():null;audit();});
render();

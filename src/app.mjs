import {surveyNames} from './terrain.mjs';
import {traverse} from './traverse.mjs';
import {assess,number,outcomeLabel} from './assessment.mjs';
import {terrainPixels,profileCSV,width,height,profileHeader} from './records.mjs';
import {openSurvey,addMark,toggleDiagonal,saveSurvey,resumeSurvey} from './journal.mjs';
import {fromMap,toMark,mapPoint,displayPair,profileScale,displaySections} from './map.mjs';
import {
  CARD_NAME,ENGINEERING_STATIONS,compareRoutes,pickForConsideration,
  fmt,routePoints,
} from './routes.mjs';
import {diffPixels,diffProfileCSV,verifyOriginals} from './differ.mjs';
import {listCases,getCase,addCase,removeCase,importCases} from './casebook.mjs';
import {beginOrder,signReadiness,buildCaseRecord,draftFromCase} from './order.mjs';

const $=id=>document.getElementById(id);
let draft=openSurvey(CARD_NAME);
let originals={png:null,csv:null};
let result;

const SURVEY_LABELS={
  'Saddle survey':'Saddle survey 原卡（西、东格 NW→SE）',
  'Reverse survey':'Reverse survey（六站相同，仅西格改接另一条边）',
  'Missing south-west':'Missing south-west（西南角缺测，透明缺测）',
  'Zero survey':'Zero survey（六站高程真零）',
};
const CONSIDERATION_LABEL={short:'少走一点（最短）',margin:'坡度余量（最缓）',manual:'手动选线'};

const on=(id,event,action)=>$(id).addEventListener(event,async e=>{
  try { await action(e); } catch(err) { $('audit').textContent=err.message; }
});
function filename(artifact){ return `saddle-traverse-${artifact}`; }
function saveBlob(name,blob){
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function download(artifact,blob){ saveBlob(filename(artifact),blob); }
function canvas(w,h){ const el=document.createElement('canvas'); el.width=w; el.height=h; return el; }
function terrainCanvas(station=draft.station){
  const el=canvas(width,height);
  el.getContext('2d').putImageData(new ImageData(terrainPixels(station),width,height),0,0);
  return el;
}
async function readImage(file){
  const picture=await createImageBitmap(file);
  try {
    const el=canvas(picture.width,picture.height), ctx=el.getContext('2d');
    ctx.drawImage(picture,0,0);
    return {data:ctx.getImageData(0,0,picture.width,picture.height).data,w:picture.width,h:picture.height,name:file.name};
  } finally { picture.close(); }
}
function formatTime(iso){
  const d=new Date(iso);
  if (Number.isNaN(d.getTime())) return iso??'';
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

/* ---------------- map + profile rendering (original workbench) ---------------- */

function renderMap(){
  const ground=displaySections(draft.station);
  const triangles=ground.map(face=>`<polygon points="${face.vertices.map(mapPoint).join(' ')}" fill="${face.supported?'transparent':'url(#missing)'}" stroke="#48614c" stroke-width="1.2"/>`).join('');
  const locations=draft.station.heights.map((z,j)=>{
    const [x,y]=fromMap([j%3,Math.floor(j/3)]);
    return `<circle cx="${x}" cy="${y}" r="5" fill="#173d2a"/><text x="${x+(j%3===2?-12:9)}" y="${y+(j<3?-7:15)}" fill="#12251b" font-size="12" text-anchor="${j%3===2?'end':'start'}">${z??'Missing'}</text>`;
  }).join('');
  const endpoints=[[0,.5,'起 (0,.5)',28,108,'start'],[2,.5,'终 (2,.5)',412,108,'end']].map(([x,y,label,tx,ty,anchor])=>{
    const [cx,cy]=fromMap([x,y]);
    return `<rect x="${cx-4}" y="${cy-4}" width="8" height="8" fill="#0f5132" stroke="#06281a" stroke-width="1.2"/><text x="${tx}" y="${ty}" fill="#06281a" font-size="10" font-weight="700" text-anchor="${anchor}">${label}</text>`;
  }).join('');
  const eng=ENGINEERING_STATIONS.map(c=>{
    const [cx,cy]=fromMap([1,c.y]);
    return `<g class="eng-station"><polygon points="${cx},${cy-6} ${cx+6},${cy} ${cx},${cy+6} ${cx-6},${cy}" fill="#1d4e89" stroke="#0b2a4a" stroke-width="1.4"/><text x="${cx+9}" y="${cy+4}" fill="#0b2a4a" font-size="11" font-weight="700">工程站 ${c.y.toFixed(2)}</text></g>`;
  }).join('');
  const guide=draft.order?`<polyline points="${routePoints({id:draft.order.routeId,y:draft.order.y}).map(mapPoint).join(' ')}" fill="none" stroke="#1d4e89" stroke-width="2.2" stroke-dasharray="7 5" opacity=".8"/>`:'';
  const marks=draft.points.map((p,i)=>{
    const [x,y]=fromMap(p);
    return `<circle cx="${x}" cy="${y}" r="7" fill="#ffe6a2" stroke="#7b391b" stroke-width="2"/><text x="${x}" y="${y+3}" text-anchor="middle" font-size="9" font-weight="700" fill="#693719">${i+1}</text>`;
  }).join('');
  $('map').innerHTML=`<defs><pattern id="missing" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0" stroke="#9aafa0" /></pattern></defs><image x="20" y="22" width="400" height="200" style="image-rendering:pixelated" href="${terrainCanvas(draft.station).toDataURL()}"/>${triangles}${guide}${endpoints}${eng}${locations}<polyline points="${draft.points.map(mapPoint).join(' ')}" fill="none" stroke="#ffe6a2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${marks}`;
}

function renderProfile(){
  const {px,py}=profileScale(result.distance);
  const line=result.segments.filter(s=>s.face).map(s=>`<path d="M${px(s.start)} ${py(s.z0)}L${px(s.end)} ${py(s.z1)}" stroke="#28583b" stroke-width="3"/>`).join('');
  const missing=result.segments.filter(s=>!s.face).map(s=>`<path d="M${px(s.start)} 125H${px(s.end)}" stroke="#a44d2f" stroke-width="4" stroke-dasharray="5 3"/>`).join('');
  let floorLine='';
  const floor=draft.limits.floor;
  if (Number.isFinite(floor)) { const y=py(floor); if (y>12&&y<132) floorLine=`<line x1="20" y1="${y}" x2="420" y2="${y}" stroke="#a44d2f" stroke-width="1.4" stroke-dasharray="6 4"/><text x="24" y="${y-4}" font-size="10" fill="#a44d2f">最低高程下限 ${floor}</text>`; }
  $('profile').innerHTML=`<path d="M20 10V130H420" stroke="#809484" fill="none"/>${floorLine}${line}${missing}`;
  $('segments').innerHTML=result.segments.map(s=>`<tr>${[s.face??'Gap',number(s.start),number(s.end),number(s.z0),number(s.z1),number(s.grade)].map(value=>`<td>${value}</td>`).join('')}</tr>`).join('');
}

/* ---------------- route comparison + order banner ---------------- */

function constraintCell(k){
  if (k.margin===null||k.margin===undefined) return '<td class="num">—</td>';
  const cls=k.pass?'good':'bad';
  return `<td class="num"><span class="${cls}">${fmt(k.margin)}</span></td>`;
}

function renderComparison(){
  const comp=compareRoutes(draft.station,draft.limits);
  $('route-rows').innerHTML=comp.routes.map(r=>{
    const cFloor=r.constraints.find(k=>k.name==='floor');
    const cGrade=r.constraints.find(k=>k.name==='grade');
    const loc=r.minLocation;
    const verdict=r.legal?'<span class="badge ok">达标</span>':r.reasons.map(esc).join('<br>');
    return `<tr class="${r.legal?'row-legal':'row-illegal'}">
      <td><strong>${r.code}</strong> <span class="muted">${esc(r.label)}</span></td>
      <td class="mono">${r.points.map(p=>`(${p[0]}, ${p[1]})`).join(' → ')}</td>
      <td class="num">${fmt(r.report.distance)}</td>
      <td class="num"><span class="${cGrade.pass?'':'bad'}">${fmt(r.report.maximum)}</span></td>
      <td class="num">${loc?`${fmt(loc.z)}<br><span class="muted">位置 (${fmt(loc.x)}, ${fmt(loc.y)})<br>断面 d=${fmt(loc.distance)}</span>`:'—'}</td>
      ${constraintCell(cFloor)}${constraintCell(cGrade)}
      <td>${r.report.complete?'<span class="good">✓ 有面</span>':'<span class="bad">✗ 缺口</span>'}</td>
      <td>${verdict}</td>
      <td><button class="choose-btn" data-route="${r.id}">选用并开案</button></td>
    </tr>`;
  }).join('');
  renderTradeoff(comp);
}

function renderTradeoff(comp){
  const {routes,legal,shortest,slackest,limits}=comp;
  const parts=[];
  parts.push(`<span>当前临时上下限：<strong>最低高程 ≥ ${limits.floor}，峰坡 |纵坡| ≤ ${limits.peak}</strong>。三条路线中 <strong>${legal.length}</strong> 条在当前限值下达标：${legal.length?legal.map(r=>esc(r.label)).join('、'):'无'}。</span>`);
  if (shortest&&slackest) {
    parts.push(`<span>两条合法路线的取舍：按「少走一点」开 <strong>${esc(shortest.label)}</strong>（实长 ${fmt(shortest.report.distance)}，峰坡 ${fmt(shortest.report.maximum)}，最低 ${fmt(shortest.minLocation.z)} @ (${fmt(shortest.minLocation.x)}, ${fmt(shortest.minLocation.y)})）；按「坡度留余量」开 <strong>${esc(slackest.label)}</strong>（实长 ${fmt(slackest.report.distance)}，峰坡 ${fmt(slackest.report.maximum)}，最低 ${fmt(slackest.minLocation.z)} @ (${fmt(slackest.minLocation.x)}, ${fmt(slackest.minLocation.y)})）。</span>`);
    if (shortest.id!==slackest.id) {
      const dLen=slackest.report.distance-shortest.report.distance;
      const dPeak=shortest.report.maximum-slackest.report.maximum;
      parts.push(`<span>交换代价：缓线比短线多走 <strong>${fmt(dLen)}</strong> 实长，峰坡低 <strong>${fmt(dPeak)}</strong>；坡限余量 ${fmt(slackest.constraints.find(k=>k.name==='grade').margin)} 对 ${fmt(shortest.constraints.find(k=>k.name==='grade').margin)}，高程下限余量 ${fmt(slackest.constraints.find(k=>k.name==='floor').margin)} 对 ${fmt(shortest.constraints.find(k=>k.name==='floor').margin)}。</span>`);
    }
  }
  const southLength=routes.find(r=>r.id==='south')?.report.distance;
  for (const r of routes.filter(r=>!r.legal)) {
    const binding=r.constraints.filter(k=>!k.pass).map(k=>{
      if (k.name==='grade') return `峰坡 ${fmt(k.value)} 超过上限 ${fmt(k.limit)}，超出 ${fmt(k.value-k.limit)}`;
      if (k.name==='floor') return `最低高程 ${fmt(k.value)} 低于下限 ${fmt(k.limit)}，差 ${fmt(k.limit-k.value)}`;
      return esc(k.detail);
    }).join('；');
    const equalDetour=southLength!==undefined&&Math.abs(r.report.distance-southLength)<1e-9&&r.id!=='south';
    parts.push(`<span>未选的 <strong>${esc(r.label)}</strong>（实长 ${fmt(r.report.distance)}${equalDetour?'，与南绕线等长':''}）主要限值：${binding}。</span>`);
  }
  const isCanonicalSaddle=draft.station?.name===CARD_NAME&&draft.station.flips?.every(f=>f===false);
  if (isCanonicalSaddle) {
    parts.push('<span class="precise">原 Saddle 卡默认限值（最低 ≥ 3、峰坡 ≤ 8.5）按真实斜边的精确结论：中线 (1,.50) 实长 2.000000、峰坡 8.000000、最低 3.500000 @ (1.500000, 0.500000)；南线 (1,.85) 实长 √449/10 ≈ 2.118962、峰坡 128/√449 ≈ 6.040693、最低 91/27 ≈ 3.370370 @ (44/27, 17/27)；北线 (1,.15) 与南线等长 2.118962，首段真实斜边坡 223/√449 ≈ 10.524021（主要限值，超 8.5 约 2.024021），其最低 49/13 ≈ 3.769231 本已达标，所以北线仅被峰坡拦下。Reverse 卡六站相同但西格改接 (1,0)→(0,1)，中线最低会落到 2.000000——斜边错的地形不能被正确 CSV 盖过去。</span>');
  } else {
    parts.push(`<span class="precise">上表按当前所选地形卡「${esc(draft.station?.name??'?')}」的现有真实斜边与断面计算；切回 Saddle survey 原卡（西、东格均 NW→SE）可查看本任务的默认三条结论。</span>`);
  }
  $('tradeoff').innerHTML=parts.join('');
}

function renderOrderBanner(){
  const banner=$('order-banner');
  if (!draft.order) { banner.hidden=true; $('sign-ok').hidden=true; return; }
  banner.hidden=false;
  const o=draft.order;
  const ev=ENGINEERING_STATIONS.find(c=>c.id===o.routeId)??{label:`工程站 (1, ${o.y})`};
  $('order-title').textContent=`本案签选：${ev.label}　·　考虑：${CONSIDERATION_LABEL[o.consideration]??o.consideration}`;
  $('order-detail').textContent=`签的三点：${routePoints({id:o.routeId,y:o.y}).map(p=>`(${p.map(v=>Number(v.toFixed(3))).join(', ')})`).join(' → ')}　｜　当前工作台已走 ${draft.points.length} 点。`;
  const readiness=signReadiness(draft);
  const badge=$('order-state'), sign=$('sign'), hint=$('sign-hint');
  if (o.status==='signed') {
    badge.textContent=`已签收归档 · ${o.caseId??''}`;
    badge.className='badge ok';
    sign.disabled=true; sign.textContent='已签收归档';
    hint.textContent='本案的独立地形 PNG、实际剖面 CSV 与签选已存入下方案卷表，点「找回」可随时恢复。';
  } else {
    badge.textContent=readiness.ok?'三点与签选一致，且当前限值达标：可以交':'尚未满足交单条件';
    badge.className=`badge ${readiness.ok?'ok':'warn'}`;
    sign.disabled=!readiness.ok;
    sign.textContent='签收并归档 · 交单';
    hint.innerHTML=readiness.reasons.map(r=>`• ${esc(r)}`).join('<br>');
  }
  const locked=!!draft.order;
  $('flip-west').disabled=locked; $('flip-east').disabled=locked;
  $('flip-west').title=locked?'签案期间斜边锁定为原卡 NW→SE；放弃本案后可自由翻斜边':'翻转西格对角线';
  $('flip-east').title=locked?'签案期间斜边锁定为原卡 NW→SE；放弃本案后可自由翻斜边':'翻转东格对角线';
}

/* ---------------- originals verification ---------------- */

function expectedTerrainStation(){ return draft.order?.card ?? draft.station; }
function expectedCsvText(){ return draft.order?.expectedCsv ?? profileCSV(result); }

function renderAudit(){
  const pngExpected=terrainPixels(expectedTerrainStation());
  let pngDiff=null;
  if (originals.png) {
    if (originals.png.w!==width||originals.png.h!==height) {
      pngDiff={kind:'size',match:false,count:0,total:width*height,mismatches:[],first:[],actualW:originals.png.w,actualH:originals.png.h};
    } else pngDiff=diffPixels(pngExpected,originals.png.data);
  }
  const csvDiff=originals.csv===null?null:diffProfileCSV(expectedCsvText(),originals.csv,profileHeader);
  const gap=result.segments.some(s=>!s.face);
  const verdict=verifyOriginals({pngDiff,csvDiff,gap});

  // one-line status kept in #audit
  const pngShort=!pngDiff?'待补':pngDiff.kind==='match'?'一致':pngDiff.kind==='size'?`尺寸不符(${pngDiff.actualW}×${pngDiff.actualH})`:`不符(${pngDiff.count}像素)`;
  const csvShort=!csvDiff?'待补':csvDiff.kind==='match'?'一致':csvDiff.kind==='format'?'数值一致格式不同':csvDiff.kind==='unparsable'?'无法解析':`不符(${csvDiff.differences.length}行)`;
  $('audit').textContent=`地形 PNG：${pngShort}；剖面 CSV：${csvShort}。`;

  // PNG block
  const pngBadge=$('png-status'), pngDetail=$('png-detail'), pngCoords=$('png-coords'), diffCanvas=$('png-diff');
  const pngStatus=verdict.pngStatus;
  pngBadge.textContent={missing:'待补',match:'一致',format:'一致',invalid:'尺寸/数据无效',mismatch:'不符'}[pngStatus]??pngStatus;
  pngBadge.className=`badge ${pngStatus==='match'?'ok':pngStatus==='missing'?'warn':'bad'}`;
  if (!pngDiff) pngDetail.textContent='尚未选择收件 PNG；收件原件应为原 40×20 地形 PNG。缺一件，核验保持待补。';
  else if (pngDiff.kind==='size') pngDetail.textContent=`收到的 PNG 是 ${pngDiff.actualW}×${pngDiff.actualH}，要求原 40×20；尺寸不符，不能作为地形原件核验。`;
  else if (pngDiff.kind==='match') pngDetail.textContent=`40×20 共 ${pngDiff.total} 个像素的 RGBA 与本单地形原件逐点相同。`;
  else {
    const cells=pngDiff.byCell.map(c=>`${c.cell==='west'?'西格 x∈[0,1)':'东格 x∈[1,2]'} ${c.count} 像素`).join('、');
    const f=pngDiff.first[0];
    pngDetail.innerHTML=`与本单地形原件有 <strong class="bad">${pngDiff.count}/${pngDiff.total}</strong> 个像素不同；差异分布：${cells}。${f?`首个差异：像素列行 (${f.x}, ${f.y}) ≈ 板坐标 (${f.world[0].toFixed(3)}, ${f.world[1].toFixed(3)})；期望 RGBA [${f.expected.join(',')}]，收件 [${f.actual.join(',')}]。`:''}红格为差异像素。`;
    pngCoords.textContent='差异像素（列,行）前 12 个：'+pngDiff.first.map(m=>`(${m.x},${m.y})`).join(' ');
    const ctx=diffCanvas.getContext('2d');
    ctx.putImageData(new ImageData(pngExpected,width,height),0,0);
    ctx.fillStyle='rgba(214,48,38,0.92)';
    for (const m of pngDiff.mismatches) ctx.fillRect(m.x,m.y,1,1);
    diffCanvas.hidden=false;
  }
  if (pngDiff?.kind!=='diff') { diffCanvas.hidden=true; pngCoords.textContent=''; }

  // CSV block
  const csvBadge=$('csv-status'), csvDetail=$('csv-detail'), csvRows=$('csv-diff-rows');
  const csvStatus=verdict.csvStatus;
  csvBadge.textContent={missing:'待补',match:'一致',format:'数值一致',invalid:'无法解析',mismatch:'不符'}[csvStatus]??csvStatus;
  csvBadge.className=`badge ${csvStatus==='match'||csvStatus==='format'?'ok':csvStatus==='missing'?'warn':'bad'}`;
  if (!csvDiff) csvDetail.textContent='尚未选择收件 CSV；收件原件应为原逐段剖面 CSV（含 face、坐标、z0/z1、signed_grade）。缺一件，核验保持待补。';
  else if (csvDiff.kind==='match') csvDetail.textContent=`与本单签选路线的原逐段 CSV 逐行逐字段相同（${csvDiff.expectedRows} 个断面段）。`;
  else if (csvDiff.kind==='format') csvDetail.textContent='数值内容一致，仅换行/文本格式不同；按同一份剖面数据处理。';
  else if (csvDiff.kind==='unparsable') csvDetail.textContent=`CSV 无法解析：${esc(csvDiff.error??'格式错误')}`;
  else csvDetail.innerHTML=`与本单期望剖面存在 <strong class="bad">${csvDiff.differences.length}</strong> 行差异（期望 ${csvDiff.expectedRows} 段 / 收件 ${csvDiff.actualRows} 段）。错路线（如两条等长绕路互换）即使配同一张合格地图也会在这里被识出：`;
  const fieldDiffs=csvDiff?.differences?.flatMap(d=>d.fields.map(f=>({label:d.label,...f})))??[];
  csvRows.innerHTML=fieldDiffs.slice(0,40).map(f=>`<tr><td>${esc(f.label)}</td><td>${esc(f.name)}</td><td class="exp">${esc(f.expected===''?'（空）':f.expected)}</td><td class="act">${esc(f.actual===''?'（空）':f.actual)}</td></tr>`).join('');
  if (fieldDiffs.length>40) csvRows.insertAdjacentHTML('beforeend',`<tr><td colspan="4">……其余 ${fieldDiffs.length-40} 处字段差异略</td></tr>`);

  // overall verdict (two independent checks, no masking)
  const box=$('verdict');
  box.className=`verdict ${verdict.verdict}`;
  if (verdict.verdict==='gap') box.textContent='核验暂停：当前实际路线穿过无原地形三角面支持的位置（证据缺口），路穿无证处须待补，不能签收。';
  else if (verdict.verdict==='pending') box.textContent=`核验状态：待补 —— 还缺 ${verdict.missing.join('、')}。缺任何一件都保持待补，不判通过。`;
  else if (verdict.verdict==='invalid') box.textContent='核验状态：原件无效 —— PNG 尺寸或 CSV 结构不符合原档要求，请收件人重新传原 40×20 地形 PNG 与原逐段 CSV。';
  else if (verdict.verdict==='mismatch') box.textContent='核验状态：原件不符，不能交单。地形 PNG 与剖面 CSV 分别判定、互不能掩盖：CSV 正确盖不过斜边接错的六站地形；PNG 合格也识出错路线 CSV（两条等长绕路同样会被行级差异识出）。详见上方差异位置。';
  else box.textContent='核验状态：通过 —— 收件地形 PNG 与逐段 CSV 均与本单签选的原卡、三点路线一致，可以随单提交。';
}

/* ---------------- case archive ---------------- */

function renderCasebook(){
  const records=listCases();
  $('case-rows').innerHTML=records.map(r=>{
    const route=ENGINEERING_STATIONS.find(c=>c.id===r.route?.id)?.label??`工程站 y=${r.route?.y??'?'}`;
    const m=r.metrics??{};
    const loc=m.minLocation;
    return `<tr>
      <td><strong>${esc(r.id)}</strong></td>
      <td class="num">${formatTime(r.signedAt??r.createdAt)}</td>
      <td>${esc(route)}<br><span class="muted">${(r.route?.points??[]).map(p=>`(${p[0]},${p[1]})`).join('→')}</span></td>
      <td>${CONSIDERATION_LABEL[r.route?.consideration]??r.route?.consideration??'—'}</td>
      <td class="num">${fmt(m.distance)}</td>
      <td class="num">${fmt(m.maximum)}</td>
      <td class="num">${loc?`${fmt(loc.z)}<br><span class="muted">(${fmt(loc.x)},${fmt(loc.y)})</span>`:'—'}</td>
      <td class="num">${r.limits?.floor??'—'} / ${r.limits?.peak??'—'}</td>
      <td><div class="case-actions">
        <button data-case-action="retrieve" data-case-id="${esc(r.id)}">找回</button>
        <button data-case-action="csv" data-case-id="${esc(r.id)}">剖面CSV</button>
        <button data-case-action="png" data-case-id="${esc(r.id)}">地形PNG</button>
        <button data-case-action="delete" data-case-id="${esc(r.id)}">删除</button>
      </div></td>
    </tr>`;
  }).join('');
  $('archive-note').textContent=records.length?`本机共留存 ${records.length} 条已签案卷；每条都含独立地形原件与实际剖面，刷新页面后仍在。`:'';
}

/* ---------------- master render ---------------- */

function render(){
  result=traverse(draft.station,draft.points);
  const state=assess(result,draft.limits);
  $('survey').value=draft.station.name;
  $('floor').value=draft.limits.floor; $('peak').value=draft.limits.peak;
  if (draft.order&&draft.points.length<3) { $('x').value=2; $('y').value=0.5; }
  $('points').textContent=draft.points.length?draft.points.map((p,i)=>`${i+1} (${displayPair(p)})`).join('  ·  '):'No route marks · 尚未放路线点';
  $('outcome').textContent=outcomeLabel(state.outcome);
  $('summary').innerHTML=[['实长 Distance',state.distance],['最低高程 Minimum Z',state.minimum],['峰坡 Peak |grade|',state.maximum],['有面支撑长度 Supported',state.support]].map(([label,value])=>`<dt>${label}</dt><dd>${number(value)}</dd>`).join('');
  $('csv').disabled=!result.segments.length; $('undo').disabled=!draft.points.length;
  renderMap(); renderProfile(); renderComparison(); renderOrderBanner(); renderCasebook(); renderAudit();
}

function mark(p){ addMark(draft,p); render(); }
function resetWorkbench(){ draft=openSurvey(CARD_NAME); $('sign-ok').hidden=true; render(); }
function startRoute(id,consideration){
  const comp=compareRoutes(draft.station,draft.limits);
  const ev=comp.routes.find(r=>r.id===id);
  if (!ev) throw new Error('未知工程站路线');
  beginOrder(draft,ev,consideration);
  $('sign-ok').hidden=true;
  $('x').value=2; $('y').value=0.5;
  render();
  $('map').scrollIntoView({behavior:'smooth',block:'center'});
}

/* ---------------- wire original workbench controls ---------------- */

for (const name of surveyNames) $('survey').add(new Option(SURVEY_LABELS[name]??name,name));
on('survey','change',e=>{ draft=openSurvey(e.target.value); $('sign-ok').hidden=true; render(); });
on('flip-west','click',()=>{ toggleDiagonal(draft,0); render(); });
on('flip-east','click',()=>{ toggleDiagonal(draft,1); render(); });
on('mark','click',()=>mark([$('x').valueAsNumber,$('y').valueAsNumber]));
on('undo','click',()=>{ draft.points.pop(); render(); });
on('map','click',event=>{
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('map').getScreenCTM().inverse());
  mark(toMark([p.x,p.y]));
});
for (const name of ['floor','peak']) on(name,'change',e=>{
  const value=e.target.valueAsNumber;
  if (!Number.isFinite(value)||(name==='peak'&&value<0)) {
    $('audit').textContent='上下限必须是有限数字，峰坡上限不能为负；已保留原限值。';
    e.target.value=draft.limits[name]; return;
  }
  draft.limits={...draft.limits,[name]:value}; render();
});
on('png','click',()=>terrainCanvas(expectedTerrainStation()).toBlob(blob=>download('terrain.png',blob)));
on('csv','click',()=>download('profile.csv',new Blob([profileCSV(result)],{type:'text/csv'})));
on('save','click',()=>download('survey.json',new Blob([saveSurvey(draft)],{type:'application/json'})));
on('open','change',async e=>{
  const file=e.target.files[0]; e.target.value='';
  if (file) {
    draft=resumeSurvey(await file.text()); $('sign-ok').hidden=true; render();
    if (draft.order && draft.points.length<3) $('map').scrollIntoView({behavior:'smooth',block:'center'});
  }
});
on('check-png','change',async e=>{
  const file=e.target.files[0]; e.target.value='';
  originals.png=file?await readImage(file):null; renderAudit();
});
on('check-csv','change',async e=>{
  const file=e.target.files[0]; e.target.value='';
  originals.csv=file?await file.text():null; renderAudit();
});

/* ---------------- wire new case workflow ---------------- */

on('pick-short','click',()=>{
  const pick=pickForConsideration(compareRoutes(draft.station,draft.limits),'short');
  if (!pick) { $('sign-hint').textContent='当前临时上下限下没有达标的合法路线，无法按「少走一点」开案；请调整上下限后重试，或在下表手动选用一条。'; return; }
  startRoute(pick.id,'short');
});
on('pick-margin','click',()=>{
  const pick=pickForConsideration(compareRoutes(draft.station,draft.limits),'margin');
  if (!pick) { $('sign-hint').textContent='当前临时上下限下没有达标的合法路线，无法按「坡度余量」开案；请调整上下限后重试，或在下表手动选用一条。'; return; }
  startRoute(pick.id,'margin');
});
$('route-rows').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-route]');
  if (!btn) return;
  try { startRoute(btn.dataset.route,'manual'); } catch(err) { $('audit').textContent=err.message; }
});
on('sign','click',()=>{
  const readiness=signReadiness(draft);
  if (!readiness.ok) throw new Error(readiness.reasons.join('；'));
  const pngUrl=terrainCanvas(expectedTerrainStation()).toDataURL('image/png');
  const record=buildCaseRecord(draft,{terrainPngDataUrl:pngUrl});
  addCase(record);
  draft.order.status='signed'; draft.order.caseId=record.id;
  render();
  const ok=$('sign-ok'); ok.hidden=false;
  ok.textContent=`已签收并归档：案号 ${record.id}。案卷独立保留原 40×20 地形 PNG 与同一单实际剖面 CSV（${record.route.id} 线，实长 ${fmt(record.metrics.distance)}，峰坡 ${fmt(record.metrics.maximum)}），可在下方案卷表找回或下载。`;
});
on('cancel-order','click',resetWorkbench);
on('new-case','click',resetWorkbench);
$('case-rows').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-case-action]');
  if (!btn) return;
  const record=getCase(btn.dataset.caseId);
  if (!record) { $('archive-note').textContent='该案卷在本机存储中不存在（可能已删除）。'; return; }
  const action=btn.dataset.caseAction;
  try {
    if (action==='retrieve') {
      draft=draftFromCase(record); $('sign-ok').hidden=true; render();
      $('map').scrollIntoView({behavior:'smooth',block:'center'});
      $('archive-note').textContent=`已找回案卷 ${record.id}：原地形、实际剖面与签选三点已恢复；可用「剖面CSV/地形PNG」重新取出原件。`;
    } else if (action==='csv') {
      saveBlob(`saddle-case-${record.id}-profile.csv`,new Blob([record.profileCsv],{type:'text/csv'}));
    } else if (action==='png') {
      const a=document.createElement('a');
      a.href=record.terrainPng||terrainCanvasFromRecord(record);
      a.download=`saddle-case-${record.id}-terrain-40x20.png`; a.click();
    } else if (action==='delete') {
      removeCase(record.id); renderCasebook();
    }
  } catch(err) { $('audit').textContent=err.message; }
});
function terrainCanvasFromRecord(record){
  const station={name:record.card.name,heights:[...record.card.heights],flips:[...record.card.flips]};
  return terrainCanvas(station).toDataURL('image/png');
}
on('export-archive','click',()=>{
  const records=listCases();
  if (!records.length) throw new Error('还没有已签案卷可导出');
  saveBlob('saddle-traverse-casebook.json',new Blob([JSON.stringify(records,null,2)+'\n'],{type:'application/json'}));
});
on('import-archive','change',async e=>{
  const file=e.target.files[0]; e.target.value='';
  if (!file) return;
  let records;
  try { records=JSON.parse(await file.text()); } catch { throw new Error('案卷 JSON 无法解析'); }
  const {added,total}=importCases(records);
  renderCasebook();
  $('archive-note').textContent=`导入完成：新增 ${added} 条案卷，本机共留存 ${total} 条。`;
});

/* Small inspection hook for automated checks; the app itself needs no globals. */
window.SaddleBench={
  get draft(){ return draft; },
  get originals(){ return originals; },
  compare:(limits=draft.limits)=>compareRoutes(draft.station,limits),
  readiness:()=>signReadiness(draft),
  cases:()=>listCases(),
};

render();

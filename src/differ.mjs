// Independent comparison of the two originals the recipient sends back:
// the 40x20 terrain PNG and the per-segment profile CSV. The two verdicts
// are computed separately so a match on one can never mask a fault in the other.

export const PNG_WIDTH=40;
export const PNG_HEIGHT=20;

export function diffPixels(expected,actual,width=PNG_WIDTH,height=PNG_HEIGHT) {
  const total=width*height;
  if (actual===null||actual===undefined) return {kind:'missing',match:false,count:0,total,mismatches:[],first:[]};
  if (!(actual.length===expected.length)||actual.length!==width*height*4) {
    return {kind:'size',match:false,count:0,total,mismatches:[],first:[],actualLength:actual.length};
  }
  const mismatches=[];
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;x++) {
      const i=4*(width*y+x);
      let differs=false;
      for (let k=0;k<4;k++) if (expected[i+k]!==actual[i+k]) { differs=true; break; }
      if (differs) {
        mismatches.push({
          x,y,
          world:[(x+0.5)*2/width,(y+0.5)/height],
          expected:[expected[i],expected[i+1],expected[i+2],expected[i+3]],
          actual:[actual[i],actual[i+1],actual[i+2],actual[i+3]],
        });
      }
    }
  }
  // Summarise which board cells carry the differences.
  const cells=new Map();
  for (const m of mismatches) {
    const cx=Math.min(1,Math.floor(m.world[0])); // x in [0,1) west cell, [1,2] east
    const key=`${cx===0?'west':'east'}`;
    cells.set(key,(cells.get(key)??0)+1);
  }
  return {
    kind:mismatches.length?'diff':'match',
    match:mismatches.length===0,
    count:mismatches.length,total,mismatches,
    first:mismatches.slice(0,12),
    byCell:[...cells.entries()].map(([cell,count])=>({cell,count})),
  };
}

export function parseCSVText(text) {
  if (typeof text!=='string') throw new Error('CSV 内容缺失');
  const normalized=text.replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  const lines=normalized.split('\n');
  while (lines.length&&lines[lines.length-1]==='') lines.pop();
  return lines.map(line=>line.split(','));
}

const canonText=text=>text.replace(/\r\n/g,'\n').replace(/\n$/,'');
const numericClose=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-6+1e-6*Math.abs(a);

// Field-level diff of two profile CSVs. Exact canonical equality is the
// authoritative original check; numeric-only formatting drift is reported
// separately so the UI can say "values agree, formatting differs".
export function diffProfileCSV(expectedText,actualText,header) {
  if (actualText===null||actualText===undefined||actualText==='') {
    return {kind:'missing',match:false,exactMatch:false,semanticMatch:false,differences:[],expectedRows:0,actualRows:0};
  }
  if (canonText(expectedText)===canonText(actualText)) {
    const rows=parseCSVText(expectedText);
    return {kind:'match',match:true,exactMatch:true,semanticMatch:true,differences:[],expectedRows:rows.length-1,actualRows:rows.length-1};
  }
  let expected,actual;
  try { expected=parseCSVText(expectedText); actual=parseCSVText(actualText); }
  catch (err) { return {kind:'unparsable',match:false,exactMatch:false,semanticMatch:false,error:err.message,differences:[]}; }
  const cols=header?header.split(','):(expected[0]??[]);
  const differences=[];
  const rowCount=Math.max(expected.length,actual.length);
  let semanticEqual=expected.length===actual.length;
  for (let r=0;r<rowCount;r++) {
    const er=expected[r]??[];
    const ar=actual[r]??[];
    const fields=[];
    const colCount=Math.max(er.length,ar.length);
    if (er.length!==ar.length) semanticEqual=false;
    for (let c=0;c<colCount;c++) {
      const ev=er[c]??'';
      const av=ar[c]??'';
      if (ev===av) continue;
      const en=Number(ev),an=Number(av);
      if (ev!==''&&av!==''&&Number.isFinite(en)&&Number.isFinite(an)&&numericClose(en,an)) continue;
      semanticEqual=false;
      fields.push({column:c,name:cols[c]??`col${c+1}`,expected:ev,actual:av});
    }
    if (fields.length) {
      differences.push({row:r,label:r===0?'表头':`第 ${r} 段（CSV 数据行 ${r}）`,fields});
    }
  }
  return {
    kind:differences.length?'diff':'format',
    match:false,
    exactMatch:false,
    semanticMatch:semanticEqual&&differences.length===0,
    differences,
    expectedRows:Math.max(0,expected.length-1),
    actualRows:Math.max(0,actual.length-1),
  };
}

// Combine the two independent checks into one order verification verdict.
// Statuses: missing | invalid | mismatch | match | format.
export function verifyOriginals({pngDiff=null,csvDiff=null,gap=false}={}) {
  const pngStatus=!pngDiff?'missing':pngDiff.kind==='match'?'match':pngDiff.kind==='size'?'invalid':'mismatch';
  const csvStatus=!csvDiff?'missing':csvDiff.kind==='match'?'match':csvDiff.kind==='format'?'format':csvDiff.kind==='unparsable'?'invalid':'mismatch';
  const pngOk=pngStatus==='match';
  const csvOk=csvStatus==='match'||csvStatus==='format';
  let verdict;
  if (gap) verdict='gap';
  else if (pngStatus==='missing'||csvStatus==='missing') verdict='pending';
  else if (pngStatus==='invalid'||csvStatus==='invalid') verdict='invalid';
  else if (!pngOk||!csvOk) verdict='mismatch';
  else verdict='verified';
  const missing=[];
  if (pngStatus==='missing') missing.push('40×20 地形 PNG');
  if (csvStatus==='missing') missing.push('逐段剖面 CSV');
  return {pngStatus,csvStatus,pngOk,csvOk,verdict,missing};
}

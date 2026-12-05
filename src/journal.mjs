import {isPoint,survey} from './terrain.mjs';
import {allowed} from './assessment.mjs';
import {ENGINEERING_STATIONS,routePoints} from './routes.mjs';
const copy = value => JSON.parse(JSON.stringify(value));

export function openSurvey(name) {
  return {station:survey(name),points:[],limits:{...allowed},order:null};
}

export function addMark(draft,p) {
  if (!isPoint(p)) throw new Error('Mark points within the survey');
  if (draft.points.length===20) throw new Error('A profile supports up to 20 marks');
  if (draft.points.at(-1)?.every((value,i)=>value===p[i])) throw new Error('Choose a distinct next mark');
  draft.points.push([...p]);
}

export function toggleDiagonal(draft,index) {
  if (![0,1].includes(index)) throw new Error('Unknown cell');
  draft.station.flips[index]=!draft.station.flips[index];
}

// Validate the persisted signed-selection stub. The full signed record lives
// in the casebook; the draft only needs the route identity and restore state.
export function normalizeOrder(raw) {
  if (raw===null||raw===undefined) return null;
  if (typeof raw!=='object') throw new Error('Invalid order selection');
  const choice=ENGINEERING_STATIONS.find(c=>c.id===raw.routeId) ??
    ENGINEERING_STATIONS.find(c=>Math.abs(c.y-Number(raw.y))<1e-12);
  if (!choice) throw new Error('Unknown engineering station in saved order');
  const consideration=['short','margin','manual'].includes(raw.consideration)?raw.consideration:'manual';
  let card=null;
  if (raw.card&&Array.isArray(raw.card.heights)&&Array.isArray(raw.card.flips)&&raw.card.flips.length===2&&
      raw.card.flips.every(f=>typeof f==='boolean')&&raw.card.heights.length===6&&
      raw.card.heights.every(z=>z===null||Number.isFinite(z))) {
    card={name:typeof raw.card.name==='string'?raw.card.name:'Saddle survey',heights:[...raw.card.heights],flips:[...raw.card.flips]};
  }
  return {
    routeId:choice.id,
    code:choice.code,
    y:choice.y,
    consideration,
    card,
    openedAt:typeof raw.openedAt==='string'?raw.openedAt:null,
    status:raw.status==='signed'?'signed':'draft',
    caseId:typeof raw.caseId==='string'?raw.caseId:null,
    expectedCsv:typeof raw.expectedCsv==='string'?raw.expectedCsv:null,
  };
}

export function saveSurvey(draft) {
  return JSON.stringify({version:1,...copy(draft)},null,2)+'\n';
}

export function resumeSurvey(text) {
  const draft=JSON.parse(text);
  if (draft.version!==1) throw new Error('Unsupported survey file');
  const stationName=draft.station?.name;
  const basis=survey(stationName);
  if (JSON.stringify(draft.station.heights)!==JSON.stringify(basis.heights)) throw new Error('Survey marks differ from the original');
  if (!Array.isArray(draft.station.flips)||draft.station.flips.length!==2||draft.station.flips.some(f=>typeof f!=='boolean')) throw new Error('Invalid diagonals');
  if (!Array.isArray(draft.points)||draft.points.length>20||!draft.points.every(isPoint)) throw new Error('Invalid route marks');
  if (!Number.isFinite(draft.limits?.floor)||!Number.isFinite(draft.limits?.peak)||draft.limits.peak<0) throw new Error('Invalid survey limits');
  const order=normalizeOrder(draft.order);
  // A saved order always carries the fixed endpoint/engineering-station shape.
  if (order && !sameRouteShape(draft.points,order)) {
    // Mid-way saves may hold only the two pre-placed marks; that is valid.
    const partial=[[0,0.5],[1,order.y]];
    const complete=routePoints({id:order.routeId,y:order.y});
    if (!pointsMatch(draft.points,partial) && !pointsMatch(draft.points,complete)) {
      throw new Error('Saved marks do not match the signed engineering route');
    }
  }
  return {station:{...basis,flips:[...draft.station.flips]},points:copy(draft.points),limits:copy(draft.limits),order};
}

function pointsMatch(a,b) {
  return Array.isArray(a)&&a.length===b.length&&a.every((p,i)=>Array.isArray(p)&&p.length===2&&
    p.every((v,j)=>Number.isFinite(v)&&Math.abs(v-b[i][j])<=1e-9));
}
function sameRouteShape(points,order) {
  return pointsMatch(points,[[0,0.5],[1,order.y],[2,0.5]]);
}

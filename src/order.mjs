import {openSurvey} from './journal.mjs';
import {
  CARD_NAME,CARD,START,routePoints,samePoints,minimumLocation,
} from './routes.mjs';
import {traverse} from './traverse.mjs';
import {assess,outcomeLabel} from './assessment.mjs';
import {profileCSV} from './records.mjs';
import {newCaseId} from './casebook.mjs';

// Open a comparison choice as a real order: snapshot the terrain card the
// comparison was judged on and actually place the fixed start plus the chosen
// engineering station. The endpoint is deliberately left for the user to
// click on the normal map.
export function beginOrder(draft,evaluation,consideration='manual') {
  const y=evaluation.y;
  const choice={id:evaluation.id,code:evaluation.code,y};
  const card={
    name:draft.station?.name??CARD_NAME,
    heights:[...(draft.station?.heights??CARD.heights)],
    flips:[...(draft.station?.flips??CARD.flips)],
  };
  draft.points=[[...START],[1,y]];
  draft.order={
    routeId:choice.id,
    code:choice.code??null,
    y,
    consideration,
    card,
    openedAt:new Date().toISOString(),
    status:'draft',
    caseId:null,
    expectedCsv:profileCSV(traverse(draft.station,routePoints(choice))),
  };
  return draft.order;
}

export function signedRoutePoints(order) {
  return routePoints({id:order.routeId,y:order.y});
}

// Everything that must be true before the order may be submitted.
export function signReadiness(draft) {
  const order=draft.order;
  if (!order) return {ok:false,reasons:['尚未开案：请先在选线表中选择一条完整路线'],result:null,state:null,target:null};
  const target=signedRoutePoints(order);
  const reasons=[];
  const card=order.card??CARD;

  if (draft.points.length<3) {
    reasons.push(`已实放 ${draft.points.length} 个点（起点与工程站）；请在普通地图上实点终点 (2, 0.5)`);
  } else if (draft.points.length>3 || !samePoints(draft.points,target)) {
    const firstDiff=draft.points.findIndex((p,i)=>!target[i]||!samePoints([p],[target[i]]));
    reasons.push(`所走三点与签选路线不一致${firstDiff>=0?`（第 ${firstDiff+1} 点应为 ${target[Math.min(firstDiff,2)].map(v=>Number(v.toFixed(3))).join(', ')}）`:''}；只有所走三点和签的路线一致时才可交`);
  }

  if (draft.station?.name!==card.name) {
    reasons.push(`当前地图不是开案时的地形卡（${card.name}）`);
  } else {
    if (JSON.stringify(draft.station.heights)!==JSON.stringify(card.heights)) reasons.push('六站高程与地形原件不一致');
    if (JSON.stringify(draft.station.flips)!==JSON.stringify(card.flips)) reasons.push('斜边已被翻动：签选依据开案时的真实斜边，请翻回后再签');
  }

  let result=null,state=null;
  try {
    result=traverse(draft.station,draft.points);
    state=assess(result,draft.limits);
  } catch (err) {
    reasons.push(`断面计算失败：${err.message}`);
  }
  if (state && !state.complete) reasons.push('连续断面存在没有原地形三角面支持的段落，路穿无证处须待补');
  if (state && state.complete && state.outcome!=='Within both limits') {
    reasons.push(`当前自填上下限下还不能签：${outcomeLabel(state.outcome)}`);
  }
  if (!Number.isFinite(draft.limits?.floor)||!Number.isFinite(draft.limits?.peak)||draft.limits.peak<0) {
    reasons.push('上下限必须是有限数字，峰坡上限不能为负');
  }
  return {ok:reasons.length===0,reasons,result,state,target};
}

// Build the immutable archived record: independent terrain original plus the
// actual walked profile, plus the signed selection and measured metrics.
export function buildCaseRecord(draft,{terrainPngDataUrl=null,now=new Date()}={}) {
  const readiness=signReadiness(draft);
  if (!readiness.ok) throw new Error(readiness.reasons.join('；'));
  const order=draft.order;
  const {result,state}=readiness;
  const card=order.card??{name:CARD_NAME,heights:[...CARD.heights],flips:[...CARD.flips]};
  return {
    version:1,
    id:order.caseId??newCaseId(now),
    createdAt:order.openedAt??now.toISOString(),
    signedAt:now.toISOString(),
    card:{name:card.name,heights:[...card.heights],flips:[...card.flips]},
    route:{
      id:order.routeId,
      code:order.code??null,
      y:order.y,
      consideration:order.consideration??'manual',
      points:signedRoutePoints(order),
    },
    limits:{floor:draft.limits.floor,peak:draft.limits.peak},
    metrics:{
      distance:state.distance,
      minimum:state.minimum,
      maximum:state.maximum,
      minLocation:minimumLocation(result),
      supported:state.support,
      complete:state.complete,
      outcome:state.outcome,
    },
    profileCsv:profileCSV(result),
    terrainPng:terrainPngDataUrl,
  };
}

// Rebuild a workbench draft from an archived case so its map, profile and
// signed selection can be inspected again after starting new cases.
export function draftFromCase(record) {
  if (!record?.route?.points) throw new Error('案卷缺少签选路线');
  const card=record.card??{name:CARD_NAME,heights:[...CARD.heights],flips:[...CARD.flips]};
  const draft=openSurvey(CARD_NAME);
  draft.station={name:card.name??CARD_NAME,heights:[...card.heights],flips:[...card.flips]};
  draft.points=record.route.points.map(p=>[...p]);
  draft.limits={
    floor:Number.isFinite(record.limits?.floor)?record.limits.floor:3,
    peak:Number.isFinite(record.limits?.peak)?record.limits.peak:8.5,
  };
  draft.order={
    routeId:record.route.id??null,
    code:record.route.code??null,
    y:record.route.y??record.route.points[1]?.[1],
    consideration:record.route.consideration??'manual',
    card:{name:card.name,heights:[...card.heights],flips:[...card.flips]},
    openedAt:record.createdAt??null,
    status:'signed',
    caseId:record.id,
    expectedCsv:typeof record.profileCsv==='string'?record.profileCsv:null,
  };
  return draft;
}

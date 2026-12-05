import {survey} from './terrain.mjs';
import {traverse} from './traverse.mjs';
import {assess,allowed} from './assessment.mjs';

// The colleague's six-station Saddle card: north row (y=0) 9,4,5 and
// south row (y=1) 0,8,3; both cells are triangulated NW corner -> SE corner.
export const CARD_NAME='Saddle survey';
export const CARD=survey(CARD_NAME);
export const START=[0,0.5];
export const END=[2,0.5];

// The only legal crossings of the common grid edge x=1.
export const ENGINEERING_STATIONS=[
  {id:'north',code:'P1',y:0.15,label:'北工程站 (1, 0.15)'},
  {id:'mid',code:'P2',y:0.50,label:'中工程站 (1, 0.50)'},
  {id:'south',code:'P3',y:0.85,label:'南工程站 (1, 0.85)'},
];

export const CONSIDERATIONS={
  short:{id:'short',label:'少走一点',hint:'在当前达标的路线里选实长最短的一条'},
  margin:{id:'margin',label:'坡度留余量',hint:'在当前达标的路线里选峰坡最小的一条'},
  manual:{id:'manual',label:'手动选线',hint:'直接选用表中某一个工程站'},
};

export function routePoints(choice) {
  let y;
  if (typeof choice==='number') y=choice;
  else if (typeof choice==='string') y=ENGINEERING_STATIONS.find(c=>c.id===choice)?.y;
  else y=choice?.y;
  if (!ENGINEERING_STATIONS.some(c=>Math.abs(c.y-y)<1e-12)) throw new Error('Unknown engineering station');
  return [[...START],[1,y],[...END]];
}

export function samePoints(a,b,eps=1e-9) {
  return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&
    a.every((p,i)=>Array.isArray(p)&&Array.isArray(b[i])&&p.length===2&&
      p.every((v,j)=>Number.isFinite(v)&&Number.isFinite(b[i][j])&&Math.abs(v-b[i][j])<=eps));
}

export function matchRouteId(points) {
  const hit=ENGINEERING_STATIONS.find(c=>samePoints(points,routePoints(c)));
  return hit?hit.id:null;
}

// The lowest elevation actually touched by the cut profile, with its board
// position and cumulative section distance. Ties keep the first occurrence.
export function minimumLocation(result) {
  let best=null;
  for (const s of result.segments) {
    const probes=[[s.z0,s.first,s.start],[s.z1,s.last,s.end]];
    for (const [z,p,d] of probes) {
      if (z===null||!Array.isArray(p)) continue;
      if (best===null||z<best.z-1e-12) {
        best={z,x:p[0],y:p[1],distance:d,face:s.face??null,leg:s.leg};
      }
    }
  }
  return best;
}

function constraint(name,pass,value,limit,margin,detail) {
  return {name,pass,value,limit,margin,detail};
}

// Judge one complete three-point route against a terrain station and limits.
export function evaluateRoute(station,choice,limits=allowed) {
  const c=typeof choice==='string'?ENGINEERING_STATIONS.find(s=>s.id===choice):choice;
  if (!c) throw new Error('Unknown engineering station');
  const lim={...allowed,...limits};
  if (!Number.isFinite(lim.floor)||!Number.isFinite(lim.peak)||lim.peak<0) {
    throw new Error('Use a finite elevation and a non-negative grade');
  }
  const points=routePoints(c);
  const result=traverse(station,points);
  const report=assess(result,lim);
  const minLocation=minimumLocation(result);
  const complete=report.complete;
  const floorPass=report.minimum!==null&&report.minimum>=lim.floor-1e-9;
  const gradePass=report.maximum!==null&&report.maximum<=lim.peak+1e-9;
  const constraints=[
    constraint('evidence',complete,complete?result.distance:null,null,null,
      complete?'每一段都有真实三角面支撑':'存在没有三角面支撑的断面，须补地形证据'),
    constraint('floor',floorPass,report.minimum,lim.floor,
      report.minimum===null?null:report.minimum-lim.floor,
      report.minimum===null?'无已知高程':`最低高程 ${report.minimum.toFixed(6)}，下限 ${lim.floor}`),
    constraint('grade',gradePass,report.maximum,lim.peak,
      report.maximum===null?null:lim.peak-report.maximum,
      report.maximum===null?'无已知坡度':`峰坡 ${report.maximum.toFixed(6)}，上限 ${lim.peak}`),
  ];
  const legal=complete&&floorPass&&gradePass;
  const reasons=constraints.filter(k=>!k.pass).map(k=>k.detail);
  return {
    id:c.id,code:c.code,y:c.y,label:c.label,
    stationPoint:[1,c.y],points,result,report,minLocation,
    limits:lim,constraints,legal,reasons,
  };
}

// Judge all three engineering-station routes on one terrain station.
export function compareRoutes(station=CARD,limits=allowed) {
  const routes=ENGINEERING_STATIONS.map(c=>evaluateRoute(station,c,limits));
  const legal=routes.filter(r=>r.legal);
  const byDistance=(a,b)=>a.report.distance-b.report.distance;
  const byPeak=(a,b)=>a.report.maximum-b.report.maximum;
  const shortest=legal.length?[...legal].sort(byDistance)[0]:null;
  const slackest=legal.length?[...legal].sort(byPeak)[0]:null;
  return {stationName:station?.name??null,limits:{...allowed,...limits},routes,legal,shortest,slackest};
}

// Apply the user's selection consideration to the current comparison.
export function pickForConsideration(comparison,mode) {
  if (mode==='short') return comparison.shortest;
  if (mode==='margin') return comparison.slackest;
  if (mode==='manual') return null;
  throw new Error('Unknown selection consideration');
}

export const fmt=value=>value===null||value===undefined?'—':(Math.abs(value)<0.0000005?0:value).toFixed(6);

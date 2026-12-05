import {test} from 'node:test';
import assert from 'node:assert/strict';
import {survey} from '../src/terrain.mjs';
import {traverse} from '../src/traverse.mjs';
import {assess} from '../src/assessment.mjs';
import {terrainPixels,profileCSV,compareCSV,profileHeader} from '../src/records.mjs';
import {
  CARD,CARD_NAME,ENGINEERING_STATIONS,routePoints,compareRoutes,
  evaluateRoute,pickForConsideration,minimumLocation,matchRouteId,
} from '../src/routes.mjs';
import {diffPixels,diffProfileCSV,verifyOriginals,parseCSVText} from '../src/differ.mjs';
import {openSurvey,addMark,saveSurvey,resumeSurvey} from '../src/journal.mjs';
import {beginOrder,signReadiness,buildCaseRecord,draftFromCase} from '../src/order.mjs';
import * as casebook from '../src/casebook.mjs';

const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps,`${a} vs ${b}`);
const ROOT=Math.sqrt(449);

test('routes | the catalogue is exactly the three engineering stations on x=1',()=>{
  assert.deepEqual(ENGINEERING_STATIONS.map(s=>s.y),[.15,.5,.85]);
  assert.deepEqual(routePoints(ENGINEERING_STATIONS[1]),[[0,.5],[1,.5],[2,.5]]);
  assert.equal(matchRouteId([[0,.5],[1,.85],[2,.5]]),'south');
  assert.equal(matchRouteId([[0,.5],[1,.2],[2,.5]]),null);
  assert.equal(CARD_NAME,'Saddle survey');
  assert.deepEqual(CARD.flips,[false,false]);
  assert.deepEqual(CARD.heights,[9,4,5,0,8,3]);
});

test('routes | Saddle mid line is the shortest legal route with peak grade 8',()=>{
  const mid=evaluateRoute(CARD,'mid',{floor:3,peak:8.5});
  assert.equal(mid.legal,true);
  close(mid.report.distance,2);
  close(mid.report.maximum,8);
  close(mid.minLocation.z,3.5);
  close(mid.minLocation.x,1.5); close(mid.minLocation.y,.5); close(mid.minLocation.distance,1.5);
  assert.equal(mid.report.outcome,'Within both limits');
  assert.deepEqual(mid.result.segments.map(s=>s.grade),[8,-5,-5,1]);
});

test('routes | Saddle south detour is legal, longer, and has the slope margin',()=>{
  const south=evaluateRoute(CARD,'south',{floor:3,peak:8.5});
  assert.equal(south.legal,true);
  close(south.report.distance,ROOT/10,1e-12);
  close(south.report.maximum,128/ROOT,1e-12);
  close(south.minLocation.z,91/27,1e-12);
  close(south.minLocation.x,44/27,1e-12);
  close(south.minLocation.y,17/27,1e-12);
  close(south.constraints.find(k=>k.name==='floor').margin,10/27,1e-12);
  close(south.constraints.find(k=>k.name==='grade').margin,8.5-128/ROOT,1e-12);
});

test('routes | Saddle north detour equals the south length but fails only the grade cap',()=>{
  const north=evaluateRoute(CARD,'north',{floor:3,peak:8.5});
  const south=evaluateRoute(CARD,'south',{floor:3,peak:8.5});
  close(north.report.distance,south.report.distance,1e-12);
  assert.equal(north.legal,false);
  assert.deepEqual(north.reasons.length,1);
  assert.match(north.reasons[0],/峰坡/);
  close(north.report.maximum,223/ROOT,1e-12);
  assert.ok(north.report.maximum>8.5+2);
  close(north.minLocation.z,49/13,1e-12);
  close(north.minLocation.x,16/13,1e-12);
  assert.ok(north.minLocation.z>=3); // floor is not the binding limit
});

test('routes | default comparison names mid as shortest and south as slackest',()=>{
  const comp=compareRoutes(CARD,{floor:3,peak:8.5});
  assert.deepEqual(comp.legal.map(r=>r.id),['mid','south']);
  assert.equal(comp.shortest.id,'mid');
  assert.equal(comp.slackest.id,'south');
  assert.equal(pickForConsideration(comp,'short').id,'mid');
  assert.equal(pickForConsideration(comp,'margin').id,'south');
});

test('routes | the Reverse card changes every west-cell section judgment',()=>{
  const rev=survey('Reverse survey');
  const comp=compareRoutes(rev,{floor:3,peak:8.5});
  assert.deepEqual(comp.legal.map(r=>r.id),['north']);
  const north=comp.routes[0];
  close(north.minLocation.z,40/13,1e-12);
  close(north.report.maximum,132/ROOT,1e-12);
  const mid=comp.routes[1];
  assert.equal(mid.legal,false);
  close(mid.minLocation.z,2);
  const south=comp.routes[2];
  assert.equal(south.legal,false);
  close(south.minLocation.z,40/27,1e-12);
  close(south.report.maximum,188/ROOT,1e-12);
});

test('routes | temporary custom limits reshuffle signability but station rules stay fixed',()=>{
  const strictFloor=compareRoutes(CARD,{floor:3.4,peak:8.5});
  // south min 91/27 ≈ 3.370 < 3.4; north fails the grade cap; only mid survives
  assert.deepEqual(strictFloor.legal.map(r=>r.id),['mid']);
  const strictPeak=compareRoutes(CARD,{floor:3,peak:7});
  assert.deepEqual(strictPeak.legal.map(r=>r.id),['south']);
  assert.equal(pickForConsideration(strictPeak,'short').id,'south');
  const lenient=compareRoutes(CARD,{floor:3,peak:11});
  assert.deepEqual(lenient.legal.map(r=>r.id),['north','mid','south']);
  assert.equal(lenient.shortest.id,'mid');
  assert.equal(lenient.slackest.id,'south');
  assert.throws(()=>evaluateRoute(CARD,'mid',{floor:NaN,peak:8.5}),/finite/);
});

test('differ | wrong diagonal PNG is located to the whole west cell, not masked by CSV',()=>{
  const saddle=terrainPixels(CARD);
  const reverse=terrainPixels(survey('Reverse survey'));
  const d=diffPixels(saddle,reverse);
  assert.equal(d.match,false);
  assert.equal(d.count,400);
  assert.deepEqual(d.byCell,[{cell:'west',count:400}]);
  assert.equal(d.first[0].x,0); assert.equal(d.first[0].y,0);
  const self=diffPixels(saddle,saddle);
  assert.equal(self.match,true); assert.equal(self.count,0);
  const missing=terrainPixels(survey('Missing south-west'));
  const md=diffPixels(saddle,missing);
  assert.equal(md.count,190);
  const transparent=md.mismatches.find(m=>m.actual[3]===0);
  assert.ok(transparent,'transparent missing pixels reported');
  assert.deepEqual(transparent.actual,[0,0,0,0]);
  assert.deepEqual(transparent.expected.slice(3),[255]);
  assert.equal(diffPixels(saddle,null).kind,'missing');
  assert.equal(diffPixels(saddle,new Uint8Array(100)).kind,'size');
});

test('differ | equal-length wrong-route CSVs produce field-level row differences',()=>{
  const csvNorth=profileCSV(traverse(CARD,routePoints('north')));
  const csvSouth=profileCSV(traverse(CARD,routePoints('south')));
  assert.equal(compareCSV(csvNorth,csvSouth),false);
  const d=diffProfileCSV(csvSouth,csvNorth,profileHeader);
  assert.equal(d.match,false);
  assert.ok(d.differences.length>=2);
  const gradeDiff=d.differences.flatMap(r=>r.fields).find(f=>f.name==='signed_grade');
  assert.ok(gradeDiff);
  assert.match(gradeDiff.expected,/6\.040693|3\.397890|1\.604559|4\.577713/);
  assert.match(gradeDiff.actual,/10\.524021|-6\.040693|-3\.397890|0\.283158/);
  assert.equal(diffProfileCSV(csvSouth,csvSouth.replaceAll('\n','\r\n'),profileHeader).kind,'match');
  assert.equal(diffProfileCSV(csvSouth,null).kind,'missing');
  // numerically equal but textually different formatting is a soft format match
  const rewritten=csvSouth.replaceAll('6.040693','6.0406930');
  const fd=diffProfileCSV(csvSouth,rewritten,profileHeader);
  assert.equal(fd.kind,'format');
  assert.equal(fd.semanticMatch,true);
  assert.deepEqual(parseCSVText('a,b\n1,2'),[['a','b'],['1','2']]);
});

test('differ | verdict combines PNG and CSV independently and keeps missing pending',()=>{
  const pngOk={kind:'match',match:true};
  const csvOk={kind:'match',exactMatch:true,semanticMatch:true};
  const pngBad={kind:'diff',match:false};
  const csvBad={kind:'diff',exactMatch:false,semanticMatch:false};
  assert.equal(verifyOriginals({pngDiff:pngOk,csvDiff:csvOk}).verdict,'verified');
  assert.equal(verifyOriginals({pngDiff:null,csvDiff:csvOk}).verdict,'pending');
  assert.deepEqual(verifyOriginals({pngDiff:null,csvDiff:null}).missing,['40×20 地形 PNG','逐段剖面 CSV']);
  // correct CSV cannot cover wrong-diagonal PNG
  assert.equal(verifyOriginals({pngDiff:pngBad,csvDiff:csvOk}).verdict,'mismatch');
  // correct PNG cannot cover wrong-route CSV
  assert.equal(verifyOriginals({pngDiff:pngOk,csvDiff:csvBad}).verdict,'mismatch');
  assert.equal(verifyOriginals({pngDiff:pngOk,csvDiff:csvOk,gap:true}).verdict,'gap');
  assert.equal(verifyOriginals({pngDiff:{kind:'size'},csvDiff:csvOk}).verdict,'invalid');
});

test('order | opening a route really places start and engineering station only',()=>{
  const draft=openSurvey('Saddle survey');
  const comp=compareRoutes(CARD,draft.limits);
  beginOrder(draft,comp.routes[1],'short'); // mid
  assert.deepEqual(draft.points,[[0,.5],[1,.5]]);
  assert.equal(draft.order.routeId,'mid');
  assert.equal(draft.order.status,'draft');
  assert.equal(draft.station.name,'Saddle survey');
  assert.deepEqual(draft.station.flips,[false,false]);
  const expectedCsv=profileCSV(traverse(CARD,routePoints('mid')));
  assert.equal(draft.order.expectedCsv,expectedCsv);
  let readiness=signReadiness(draft);
  assert.equal(readiness.ok,false);
  assert.match(readiness.reasons[0],/实放 2 个点/);
  addMark(draft,[2,.5]);
  readiness=signReadiness(draft);
  assert.equal(readiness.ok,true,readiness.reasons.join('；'));
});

test('order | signing requires the exact three walked points and current limits',()=>{
  const draft=openSurvey('Saddle survey');
  beginOrder(draft,evaluateRoute(CARD,'south'),'margin');
  addMark(draft,[2,.6]); // wrong endpoint
  assert.equal(signReadiness(draft).ok,false);
  assert.match(signReadiness(draft).reasons.join(''),/与签选路线不一致/);
  draft.points.pop(); addMark(draft,[2,.5]);
  assert.equal(signReadiness(draft).ok,true);
  draft.limits.peak=5;
  const blocked=signReadiness(draft);
  assert.equal(blocked.ok,false);
  assert.match(blocked.reasons.join(''),/峰坡/);
  draft.limits.peak=8.5; draft.limits.floor=3.4;
  assert.equal(signReadiness(draft).ok,false); // south min 3.370 < 3.4
});

test('order | signed record archives independent terrain and profile and restores',()=>{
  const draft=openSurvey('Saddle survey');
  beginOrder(draft,evaluateRoute(CARD,'mid'),'short');
  addMark(draft,[2,.5]);
  const record=buildCaseRecord(draft,{terrainPngDataUrl:'data:image/png;base64,TEST'});
  assert.match(record.id,/^ST-/);
  assert.deepEqual(record.route.points,[[0,.5],[1,.5],[2,.5]]);
  assert.equal(record.route.consideration,'short');
  close(record.metrics.distance,2); close(record.metrics.maximum,8); close(record.metrics.minimum,3.5);
  assert.ok(record.profileCsv.split('\n')[1].startsWith('1,1B,'));
  assert.equal(record.terrainPng,'data:image/png;base64,TEST');
  assert.deepEqual(record.card.flips,[false,false]);
  const restored=draftFromCase(record);
  assert.deepEqual(restored.points,[[0,.5],[1,.5],[2,.5]]);
  assert.equal(restored.order.status,'signed');
  assert.equal(restored.order.caseId,record.id);
  assert.equal(restored.limits.peak,8.5);
});

test('journal | mid-way order with two placed marks survives save and reopen',()=>{
  const draft=openSurvey('Saddle survey');
  beginOrder(draft,evaluateRoute(CARD,'mid'),'short');
  assert.deepEqual(draft.points,[[0,.5],[1,.5]]);
  assert.throws(()=>addMark(draft,[1,.5]),/distinct/); // repeated last mark refused
  const text=saveSurvey(draft);
  const reopened=resumeSurvey(text);
  assert.equal(reopened.order.routeId,'mid');
  assert.deepEqual(reopened.points,[[0,.5],[1,.5]]);
  addMark(reopened,[2,.5]);
  assert.equal(signReadiness(reopened).ok,true);
});

test('casebook | ledger persists records through a memory storage and merges imports',()=>{
  const mem=new Map();
  globalThis.localStorage={
    getItem:k=>mem.has(k)?mem.get(k):null,
    setItem:(k,v)=>mem.set(k,String(v)),
    removeItem:k=>mem.delete(k),
  };
  casebook.addCase({id:'ST-A',route:{id:'mid',points:[[0,.5],[1,.5],[2,.5]]},signedAt:'2026-12-05T10:00:00Z'});
  casebook.addCase({id:'ST-B',route:{id:'south',points:[[0,.5],[1,.85],[2,.5]]},signedAt:'2026-12-05T11:00:00Z'});
  assert.deepEqual(casebook.listCases().map(r=>r.id),['ST-B','ST-A']);
  assert.equal(casebook.getCase('ST-A').id,'ST-A');
  const merged=casebook.importCases([
    {id:'ST-A',route:{points:[]}},
    {id:'ST-C',route:{id:'north',points:[[0,.5],[1,.15],[2,.5]]}},
  ]);
  assert.deepEqual(merged,{added:1,total:3});
  casebook.removeCase('ST-B');
  // ST-C has no timestamp, so the descending signed-time sort places it last
  assert.deepEqual(casebook.listCases().map(r=>r.id),['ST-A','ST-C']);
  delete globalThis.localStorage;
  assert.deepEqual(casebook.listCases(),[]);
});

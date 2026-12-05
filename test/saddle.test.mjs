import {test} from 'node:test';
import assert from 'node:assert/strict';
import {survey,faces,supporting,elevation,isPoint} from '../src/terrain.mjs';
import {traverse,faceCuts} from '../src/traverse.mjs';
import {assess,number} from '../src/assessment.mjs';
import {terrainPixels,profileCSV,compareCSV,comparePixels} from '../src/records.mjs';
import {openSurvey,addMark,toggleDiagonal,saveSurvey,resumeSurvey} from '../src/journal.mjs';
import {fromMap,toMark,mapPoint,displayPair,profileScale,displaySections} from '../src/map.mjs';

const h=(y=.5)=>[[0,.5],[1,y],[2,.5]];
const ground=survey('Saddle survey');
const miss=survey('Missing south-west');
const series=(route=h(),terrain=ground)=>traverse(terrain,route);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} vs ${b}`);
const pixel=(data,x,y)=>[...data.slice(4*(40*y+x),4*(40*y+x)+4)];

test('terrain | same six stations give two different surface interiors',()=>{
  const twin=survey('Reverse survey');
  assert.deepEqual(ground.heights,twin.heights);
  const p=[.5,.5];
  assert.equal(elevation(supporting(faces(ground),p),p),8.5);
  assert.equal(elevation(supporting(faces(twin),p),p),2);
});
test('terrain | the missing south-west leaves a supported north triangle',()=>{
  assert.deepEqual(faces(miss).map(f=>f.supported),[true,false,true,true]);
});
test('terrain | zero is still a surveyed corner',()=>{
  const p=[0,1]; assert.equal(elevation(supporting(faces(ground),p),p),0);
});
test('terrain | two adjacent cells agree along their common edge',()=>{
  const p=[1,.35]; const mesh=faces(ground);
  close(elevation(mesh[0],p),5.4); close(elevation(mesh[3],p),5.4);
});
test('terrain | finite surveyed marks and known fixture names only',()=>{
  assert.equal(isPoint([2,1]),true); assert.equal(isPoint([2.01,1]),false);
  assert.equal(isPoint([NaN,1]),false); assert.throws(()=>survey('Other'));
});

test('traverse | cut every crossed diagonal even when end heights agree across surveys',()=>{
  const main=series(); const twin=series(h(),survey('Reverse survey'));
  assert.deepEqual(main.segments.map(s=>s.end),[.5,1,1.5,2]);
  assert.deepEqual(main.segments.map(s=>s.grade),[8,-5,-5,1]);
  assert.deepEqual([main.segments[0].z0,main.segments.at(-1).z1],[4.5,4]);
  assert.deepEqual([twin.segments[0].z0,twin.segments.at(-1).z1],[4.5,4]);
});
test('traverse | an edge coincident with a missing face stays supported',()=>{
  const [{face,z0,z1}]=series([[0,0],[1,1]],miss).segments;
  assert.deepEqual([face,z0,z1],['1A',9,8]);
});
test('traverse | touching a multi-face vertex creates no empty segment',()=>{
  assert.deepEqual(faceCuts(faces(ground),[0,0],[2,0]),[0,.5,1]);
});
test('traverse | route over an unsupported triangle reports its exact gap',()=>{
  const result=series(h(),miss); assert.equal(result.segments[0].face,null);
  assert.equal(result.segments[0].end,.5); assert.equal(result.segments[0].grade,null);
});
test('traverse | reversing the route reverses the sign of each grade',()=>{
  assert.deepEqual(series(h().reverse()).segments.map(s=>s.grade),[-1,5,5,-8]);
});

test('assessment | two qualifying routes trade actual distance against peak grade',()=>{
  const short=assess(series()), gentle=assess(series(h(.85)));
  assert.equal(short.outcome,gentle.outcome); assert.equal(short.outcome,'Within both limits');
  assert.ok(short.distance<gentle.distance&&short.maximum>gentle.maximum);
  close(short.minimum,3.5); close(gentle.minimum,91/27);
});
test('assessment | the equally long north route fails the grade upper bound',()=>{
  const north=assess(series(h(.15))), south=assess(series(h(.85)));
  close(north.distance,south.distance); assert.ok(north.maximum>10.52);
  assert.equal(north.outcome,'Grade exceeds limit');
});
test('assessment | zero slope at true zero is accepted on inclusive limits',()=>{
  const zero=assess(series(h(),survey('Zero survey')),{floor:0,peak:0});
  assert.deepEqual([zero.complete,zero.minimum,zero.maximum,zero.outcome],[true,0,0,'Within both limits']);
});
test('assessment | adequate known parts do not sign for an unsupported gap',()=>{
  const report=assess(series(h(),miss));
  assert.deepEqual([report.support,report.minimum,report.maximum,report.outcome],[1.5,3.5,5,'Evidence gap']);
});
test('assessment | blank and invalid limits do not masquerade as zero',()=>{
  assert.throws(()=>assess(series(),{floor:NaN,peak:8.5})); assert.equal(number(null),'—');
  assert.equal(assess(series([])).outcome,'Mark a line');
});

test('records | terrain originals reject the wrong diagonal with identical stations',()=>{
  assert.equal(comparePixels(terrainPixels(ground),terrainPixels(survey('Reverse survey'))),false);
});
test('records | same endpoint and distance routes have different actual CSV rows',()=>{
  assert.equal(compareCSV(profileCSV(series(h(.15))),profileCSV(series(h(.85)))),false);
});
test('records | transparent absence and opaque zero serialize separately',()=>{
  assert.deepEqual(pixel(terrainPixels(miss),0,19),[0,0,0,0]);
  assert.deepEqual(pixel(terrainPixels(survey('Zero survey')),0,19),[16,39,25,255]);
});
test('records | missing slope fields stay blank at exact gap station',()=>{
  assert.equal(profileCSV(series(h(),miss)).split('\n')[1],'1,,0.000000,0.500000,0.500000,0.500000,0.000000,0.500000,,,');
});
test('records | full PNG-sized original and newline normalization are checked',()=>{
  const board=terrainPixels(ground), csv=profileCSV(series());
  assert.equal(board.length,3200); assert.equal(comparePixels(board,board.subarray(4)),false);
  assert.equal(compareCSV(csv,csv.replaceAll('\n','\r\n')),true);
});

test('journal | two placed marks survive reopen and the last mark is a new entry',()=>{
  const draft=openSurvey('Saddle survey'); addMark(draft,[0,.5]); addMark(draft,[1,.85]);
  const reopened=resumeSurvey(saveSurvey(draft)); addMark(reopened,[2,.5]);
  assert.equal(draft.points.length,2); assert.deepEqual(reopened.points,h(.85));
});
test('journal | switching diagonals and limits persists in the same file',()=>{
  const draft=openSurvey('Saddle survey'); toggleDiagonal(draft,0); draft.limits.peak=7;
  assert.deepEqual(resumeSurvey(saveSurvey(draft)),draft);
});
test('journal | a changed source cannot replace earlier marks in the old record',()=>{
  const a=openSurvey('Saddle survey'), saved=saveSurvey(a); const b=openSurvey('Reverse survey'); addMark(b,[0,1]);
  assert.deepEqual(resumeSurvey(saved).station.flips,[false,false]);
});
test('journal | source height edits in a saved file are refused',()=>{
  const draft=openSurvey('Saddle survey'); draft.station.heights[0]=10;
  assert.throws(()=>resumeSurvey(saveSurvey(draft)),/original/);
});
test('journal | repeated points and outside marks are refused',()=>{
  const draft=openSurvey('Saddle survey'); addMark(draft,[0,0]);
  assert.throws(()=>addMark(draft,[0,0])); assert.throws(()=>addMark(draft,[-1,0]));
});

test('map | pointer marks invert the survey transformation',()=>{
  assert.deepEqual(toMark(fromMap([1,.85])),[1,.85]);
});
test('map | at an original station the mark is exactly on the endpoint',()=>{
  assert.equal(mapPoint([2,1]),'420,222');
});
test('map | profile uses cumulative horizontal distance for its coordinates',()=>{
  const p=profileScale(2); assert.deepEqual([p.px(0),p.px(.5),p.px(2),p.py(0)],[20,120,420,120]);
});
test('map | marker labels expose user coordinates without padded zeros',()=>{
  assert.equal(displayPair([0,.85]),'0, 0.85');
});
test('map | only unsupported faces use their missing display state',()=>{
  assert.equal(displaySections(miss).filter(f=>!f.supported).length,1);
});

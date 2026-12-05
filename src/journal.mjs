import {isPoint,survey} from './terrain.mjs';
import {allowed} from './assessment.mjs';
const copy = value => JSON.parse(JSON.stringify(value));
export function openSurvey(name) { return {station:survey(name),points:[],limits:{...allowed}}; }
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
export function saveSurvey(draft) { return JSON.stringify({version:1,...copy(draft)},null,2)+'\n'; }
export function resumeSurvey(text) {
  const draft=JSON.parse(text);
  if (draft.version!==1) throw new Error('Unsupported survey file');
  const basis=survey(draft.station?.name);
  if (JSON.stringify(draft.station.heights)!==JSON.stringify(basis.heights)) throw new Error('Survey marks differ from the original');
  if (!Array.isArray(draft.station.flips)||draft.station.flips.length!==2||draft.station.flips.some(f=>typeof f!=='boolean')) throw new Error('Invalid diagonals');
  if (!Array.isArray(draft.points)||draft.points.length>20||!draft.points.every(isPoint)) throw new Error('Invalid route marks');
  if (!Number.isFinite(draft.limits?.floor)||!Number.isFinite(draft.limits?.peak)||draft.limits.peak<0) throw new Error('Invalid survey limits');
  return {station:{...basis,flips:[...draft.station.flips]},points:copy(draft.points),limits:copy(draft.limits)};
}

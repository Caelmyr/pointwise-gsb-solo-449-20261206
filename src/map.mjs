import { faces } from './terrain.mjs';
export const fromMap=([x,y])=>[20+200*x,22+200*y];
const grid=value=>Math.round(value*20)/20;
export const toMark=([x,y])=>[grid((x-20)/200),grid((y-22)/200)];
export const mapPoint=p=>fromMap(p).join(',');
export const displayPair=p=>p.map(x=>Number(x.toFixed(3))).join(', ');
export const profileScale=distance=>({px:x=>20+400*x/(distance||1),py:z=>120-z*11});
export const displaySections=station=>faces(station);

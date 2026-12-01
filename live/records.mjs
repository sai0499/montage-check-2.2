import {project,purchase} from "../src/domain.mjs";
export const projects=[project,{id:"PD-DEMO-08",order:"MB-208",name:"Dachanlage Marburg",sku:"PV-MOD-450",needed:16,cutoff:"2026-12-02",cutoffLabel:"Mittwoch",install:"2026-12-03T08:00:00+01:00"}];
export const orders=[purchase,{id:"MB-208",projectId:"PD-DEMO-08",sku:"PV-MOD-450",ordered:16,received:0}];

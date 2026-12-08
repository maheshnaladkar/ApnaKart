// Checks the multiple-order-assignment rules (no database needed): node scripts/checkBatching.mjs
import {batchRule,compatible,checkBatch,suggestBatches,dropSequence,slotGapMin} from "../src/utils/batching.js";
let failed=0;
const t=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const ist=(day,h)=>new Date(new Date(`${day}T${String(h).padStart(2,"0")}:00:00Z`).getTime()-5.5*3600e3);
const DAY="2026-12-03";
// Pune-ish points. 0.01 degree of latitude is about 1.1 km.
const at=(dLat,dLng=0)=>({lat:18.5204+dLat,lng:73.8567+dLng});
let n=0;
const order=(drop,startH,extra={})=>({_id:String(++n).padStart(24,"a"),status:"packed",dropLocation:drop||{lat:null,lng:null},
 deliverySlot:startH===null?{}:{id:`${DAY}|${startH}`,start:ist(DAY,startH),end:ist(DAY,startH+2)},items:[{vendor:"v1",availability:"available"}],createdAt:new Date(2026,11,3,9,n),...extra});
const rule=batchRule({batchMaxOrders:3,batchMaxDropKm:2,batchSlotGapMin:0});

// rule parsing
t("defaults",batchRule({}),{maxOrders:3,maxDropKm:2,slotGapMin:0});
t("max orders is at least 1",batchRule({batchMaxOrders:0}).maxOrders,1);
t("max orders is capped",batchRule({batchMaxOrders:500}).maxOrders,10);
t("garbage falls back to defaults",batchRule({batchMaxOrders:"abc",batchMaxDropKm:null}),{maxOrders:3,maxDropKm:2,slotGapMin:0});

// pairs
const a=order(at(0),8), near=order(at(0.01),8), far=order(at(0.05),8), nextSlot=order(at(0.005),10), later=order(at(0.005),14), noPin=order(null,8), noSlot=order(at(0),null);
t("close + same slot -> ok",compatible(a,near,rule).ok,true);
t("about 1.1 km apart is reported",compatible(a,near,rule).km,1.11);
t("5.5 km apart -> too_far",compatible(a,far,rule).reason,"too_far");
t("adjacent slots (8-10, 10-12) touch -> ok",compatible(a,nextSlot,rule).ok,true);
t("four hours apart (8-10 vs 14-16) -> slot_gap",compatible(a,later,rule).reason,"slot_gap");
t("gap is reported in minutes",compatible(a,later,rule).gapMin,240);
t("gap allowance lets them through",compatible(a,later,batchRule({batchSlotGapMin:240})).ok,true);
t("no pin -> no_pin",compatible(a,noPin,rule).reason,"no_pin");
t("no slot -> no_slot",compatible(a,noSlot,rule).reason,"no_slot");
t("compatibility is symmetric",compatible(near,a,rule).ok,compatible(a,near,rule).ok);
t("slot gap math",slotGapMin({start:0,end:60000*120},{start:60000*180,end:60000*300}),60);

// checkBatch
t("two good orders pass",checkBatch([a,near],rule).ok,true);
t("one far order fails with the pair named",checkBatch([a,near,far],rule).problems.map(p=>p.type+":"+p.reason),["incompatible:too_far","incompatible:too_far"]);
t("over capacity",checkBatch([a,near,order(at(0.002),8),order(at(0.003),8)],rule).problems[0].type,"capacity");
t("capacity counts what the partner already holds",checkBatch([a,near],rule,{loaded:2}).problems[0].type,"capacity");
t("new orders must also fit the partner's open orders",checkBatch([a],rule,{others:[far]}).ok,false);
t("two old orders that do not fit each other are not our concern",checkBatch([a],rule,{others:[far,order(at(0.2),8)]}).problems.length,2);
t("an old order that fits is fine",checkBatch([a],rule,{others:[near]}).ok,true);

// route order: nearest neighbour from the earliest slot
const r1=order(at(0),8), r2=order(at(0.03),8), r3=order(at(0.01),8);
t("drop sequence goes to the nearest next",dropSequence([r1,r2,r3]).ids,[r1._id,r3._id,r2._id]);
t("drop sequence length",dropSequence([r1,r2,r3]).km,3.3);
t("empty sequence",dropSequence([]),{ids:[],km:0});

// suggestions
const s1=order(at(0),8),s2=order(at(0.004),8),s3=order(at(0.008),10),s4=order(at(0.006),8),lone=order(at(0.3),8),pinless=order(null,8),slotless=order(at(0),null);
const sug=suggestBatches([s1,s2,s3,s4,lone,pinless,slotless],rule);
t("one batch of three (capacity), the 4th is left for another",sug.batches.map(b=>b.ids.length),[3]);
t("the batch holds the closest ones to the first order",sug.batches[0].ids.sort(),[s1._id,s2._id,s4._id].sort());
t("lone order is not batched",sug.batches.flatMap(b=>b.ids).includes(lone._id),false);
t("orders without a pin or slot are counted, not batched",sug.unbatchable,2);
t("batch carries its slot window",[sug.batches[0].slot.start.toISOString(),sug.batches[0].slot.end.toISOString()],[ist(DAY,8).toISOString(),ist(DAY,10).toISOString()]);
t("shared shop counted",sug.batches[0].sharedShops,1);
t("a different shop each -> none shared",suggestBatches([order(at(0),8,{items:[{vendor:"x"}]}),order(at(0.001),8,{items:[{vendor:"y"}]})],rule).batches[0].sharedShops,0);
t("unavailable items do not count as a shop",suggestBatches([order(at(0),8,{items:[{vendor:"x",availability:"unavailable"}]}),order(at(0.001),8,{items:[{vendor:"x",availability:"unavailable"}]})],rule).batches[0].sharedShops,0);
t("batching off (max 1) suggests nothing",suggestBatches([s1,s2],batchRule({batchMaxOrders:1})).batches,[]);
t("no orders",suggestBatches([],rule),{batches:[],unbatchable:0});
t("a group never mixes incompatible members (A-B ok, B-C ok, A-C too far)",
 suggestBatches([order(at(0),8),order(at(0.015),8),order(at(0.03),8)],batchRule({batchMaxDropKm:2})).batches.map(b=>b.ids.length),[2]);
t("every order is in at most one batch",(()=>{const l=Array.from({length:12},(_,i)=>order(at(i*0.002),8));const ids=suggestBatches(l,rule).batches.flatMap(b=>b.ids);return ids.length===new Set(ids).size;})(),true);
t("mongoose-like documents work (toObject)",suggestBatches([{toObject:()=>s1},{toObject:()=>s2}],rule).batches.length,1);
if(failed){console.error(failed+" check(s) failed");process.exit(1);}console.log("All batching checks passed");

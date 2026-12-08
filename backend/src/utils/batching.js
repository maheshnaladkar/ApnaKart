// Multiple order assignment: which orders can ride with ONE delivery partner.
// Two orders are compatible when
//   1. their drop points are close together (straight-line km between the customers' pins), and
//   2. their delivery slots overlap, or are no more than `slotGapMin` minutes apart.
// A partner can also never hold more than `maxOrders` open orders at once.
// Pure functions only (no database), so the rules are easy to check: node scripts/checkBatching.mjs
import {parsePoint,haversineKm} from "./geo.js";

export const BATCH_DEFAULTS={batchMaxOrders:3,batchMaxDropKm:2,batchSlotGapMin:0};
export const BATCH_FIELDS=Object.keys(BATCH_DEFAULTS);
export const MAX_BATCH_LIMIT=10; // hard ceiling, whatever the admin types

// Settings (as stored) -> the rule used below
export function batchRule(cfg={}){
 const n=(v,d)=>Number.isFinite(Number(v))&&v!==""&&v!==null&&v!==undefined?Number(v):d;
 return {
  maxOrders:Math.min(MAX_BATCH_LIMIT,Math.max(1,Math.floor(n(cfg.batchMaxOrders,BATCH_DEFAULTS.batchMaxOrders)))),
  maxDropKm:Math.max(0,n(cfg.batchMaxDropKm,BATCH_DEFAULTS.batchMaxDropKm)),
  slotGapMin:Math.max(0,n(cfg.batchSlotGapMin,BATCH_DEFAULTS.batchSlotGapMin))
 };
}

const plain=o=>typeof o?.toObject==="function"?o.toObject():o;
export const dropOf=o=>{const x=plain(o);return parsePoint(x?.dropLocation?.lat,x?.dropLocation?.lng);};
export function slotOf(o){
 const s=plain(o)?.deliverySlot;
 const a=s?.start?new Date(s.start).getTime():NaN,b=s?.end?new Date(s.end).getTime():NaN;
 return Number.isFinite(a)&&Number.isFinite(b)&&b>a?{start:a,end:b}:null;
}
const idOf=o=>String(plain(o)._id);

// Minutes between two slot windows (0 when they overlap or touch)
export const slotGapMin=(a,b)=>Math.max(0,Math.max(a.start,b.start)-Math.min(a.end,b.end))/60000;

// Can these two orders share a partner? -> {ok, reason?, km?, gapMin?}. reason: no_pin | no_slot | too_far | slot_gap
export function compatible(a,b,rule){
 const pa=dropOf(a),pb=dropOf(b);
 if(!pa||!pb) return {ok:false,reason:"no_pin"};
 const sa=slotOf(a),sb=slotOf(b);
 if(!sa||!sb) return {ok:false,reason:"no_slot"};
 const km=Math.round(haversineKm(pa,pb)*100)/100;
 const gapMin=Math.round(slotGapMin(sa,sb));
 if(km>rule.maxDropKm) return {ok:false,reason:"too_far",km,gapMin};
 if(gapMin>rule.slotGapMin) return {ok:false,reason:"slot_gap",km,gapMin};
 return {ok:true,km,gapMin};
}

// Is this set of orders fine for one partner?
//  `loaded` = open orders the partner already holds (they use up capacity)
//  `others` = the open, not-yet-collected orders among them: the new ones must fit with these too
// -> {ok, problems:[{type:"capacity"|"incompatible", ...}]}
export function checkBatch(orders,rule,{loaded=0,others=[]}={}){
 const problems=[];
 if(orders.length+loaded>rule.maxOrders) problems.push({type:"capacity",max:rule.maxOrders,have:loaded,adding:orders.length});
 const all=[...others,...orders];
 const newIds=new Set(orders.map(idOf));
 for(let i=0;i<all.length;i++) for(let j=i+1;j<all.length;j++){
  if(!newIds.has(idOf(all[i]))&&!newIds.has(idOf(all[j]))) continue; // two old orders: not our concern
  const c=compatible(all[i],all[j],rule);
  if(!c.ok) problems.push({type:"incompatible",reason:c.reason,orders:[idOf(all[i]),idOf(all[j])],km:c.km,gapMin:c.gapMin});
 }
 return {ok:problems.length===0,problems};
}

// Visit order for the drops: nearest neighbour, starting at the order with the earliest slot
export function dropSequence(orders){
 const left=[...orders].sort((a,b)=>(slotOf(a)?.start??0)-(slotOf(b)?.start??0)||idOf(a).localeCompare(idOf(b)));
 if(!left.length) return {ids:[],km:0};
 const route=[left.shift()];
 let km=0;
 while(left.length){
  const cur=dropOf(route[route.length-1]);
  let best=0,bd=Infinity;
  left.forEach((o,i)=>{const d=haversineKm(cur,dropOf(o));if(d<bd){bd=d;best=i;}});
  km+=bd;
  route.push(left.splice(best,1)[0]);
 }
 return {ids:route.map(idOf),km:Math.round(km*10)/10};
}

const vendorsOf=o=>[...new Set((plain(o).items||[]).filter(i=>i.availability!=="unavailable").map(i=>String(i.vendor)))];

// Group waiting orders into batches (2 or more orders each). Greedy: take the order with the earliest slot, then add the
// nearest order that is compatible with EVERY order already in the group, until the group is full.
// Returns {batches:[{ids,route,km,sharedShops,slot:{start,end}}], unbatchable:n} where `unbatchable` = orders without a pin or slot.
export function suggestBatches(orders,rule,limit=200){
 const usable=orders.filter(o=>dropOf(o)&&slotOf(o));
 const unbatchable=orders.length-usable.length;
 if(rule.maxOrders<2) return {batches:[],unbatchable};
 let left=usable.slice(0,limit).sort((a,b)=>slotOf(a).start-slotOf(b).start||String(plain(a).createdAt).localeCompare(String(plain(b).createdAt))||idOf(a).localeCompare(idOf(b)));
 const batches=[];
 while(left.length){
  const seed=left[0];
  const group=[seed];
  const near=left.slice(1).map(o=>({o,d:haversineKm(dropOf(seed),dropOf(o))})).sort((x,y)=>x.d-y.d);
  for(const {o} of near){
   if(group.length>=rule.maxOrders) break;
   if(group.every(g=>compatible(g,o,rule).ok)) group.push(o);
  }
  const taken=new Set(group.map(idOf));
  left=left.filter(o=>!taken.has(idOf(o)));
  if(group.length<2) continue;
  const seq=dropSequence(group);
  const shops=new Map();
  group.forEach(o=>vendorsOf(o).forEach(v=>shops.set(v,(shops.get(v)||0)+1)));
  const slots=group.map(slotOf);
  batches.push({
   ids:group.map(idOf),route:seq.ids,km:seq.km,
   sharedShops:[...shops.values()].filter(n=>n>1).length,
   slot:{start:new Date(Math.min(...slots.map(s=>s.start))),end:new Date(Math.max(...slots.map(s=>s.end)))}
  });
 }
 return {batches,unbatchable};
}

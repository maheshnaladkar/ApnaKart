// Order preparation timer. Every shop in an order moves through four steps of its own:
//   accepted -> preparing (the shop says how many minutes it needs) -> packed -> ready for pickup
// When EVERY shop of the order is ready, the order itself becomes "packed" (= ready for pickup) and the delivery partner can collect it.
// Everything here is plain logic (no database): node scripts/checkPrep.mjs
import {liveVendors} from "./pickup.js";

export const STAGES=["accepted","preparing","packed","ready"];
export const DEFAULT_PREP_MIN=15, MIN_PREP_MIN=1, MAX_PREP_MIN=240;
const idOf=v=>String(v&&typeof v==="object"&&v._id?v._id:v);
const plain=o=>typeof o?.toObject==="function"?o.toObject():o;
export const rank=s=>STAGES.indexOf(s);
export const entryFor=(order,vendorId)=>(plain(order).prep||[]).find(p=>idOf(p.vendor)===idOf(vendorId))||null;

// Where a shop is with this order. Orders from before this feature have no entry: they count as "ready" once packed.
export function stageOf(order,vendorId){
 const o=plain(order),e=entryFor(o,vendorId);
 if(e) return e.stage;
 return ["packed","out_for_delivery","delivered"].includes(o.status)?"ready":"accepted";
}

// "How long will it take" must be a whole number of minutes in range. -> {value} | {error}
export function cleanMinutes(v,fallback=DEFAULT_PREP_MIN){
 if(v===undefined||v===null||v==="") return {value:fallback};
 const n=Number(v);
 if(!Number.isFinite(n)||!Number.isInteger(n)||n<MIN_PREP_MIN||n>MAX_PREP_MIN) return {error:`Preparation time must be between ${MIN_PREP_MIN} and ${MAX_PREP_MIN} minutes`};
 return {value:n};
}

// Move a shop one step forward. `entry` is its current record (or null before the first step).
// -> {entry} the new record, or {error}. Steps cannot be skipped or repeated.
export function advance(entry,to,{now=new Date(),minutes,defaultMin=DEFAULT_PREP_MIN,vendor,acceptedAt=null}={}){
 if(!STAGES.includes(to)||to==="accepted") return {error:"Invalid preparation step"};
 const cur=entry?.stage||"accepted";
 if(rank(to)<=rank(cur)) return {error:"This step is already done"};
 if(rank(to)>rank(cur)+1) return {error:"Do the steps in order: preparing, packed, ready for pickup"};
 const next={vendor:idOf(entry?.vendor??vendor),stage:to,acceptedAt:entry?.acceptedAt||acceptedAt||null,startedAt:entry?.startedAt||null,packedAt:entry?.packedAt||null,readyAt:entry?.readyAt||null,promisedMin:entry?.promisedMin||null};
 if(to==="preparing"){
  const m=cleanMinutes(minutes,defaultMin);
  if(m.error) return {error:m.error};
  next.startedAt=now;next.promisedMin=m.value;
 }
 if(to==="packed") next.packedAt=now;
 if(to==="ready") next.readyAt=now;
 return {entry:next};
}

// "Skip the timer": the shop goes straight to ready. Keeps what was already recorded; nothing is invented, so the shop's
// statistics only use orders where preparing was really started.
export function skipToReady(entry,{now=new Date(),vendor,acceptedAt=null}={}){
 if((entry?.stage||"accepted")==="ready") return {error:"This step is already done"};
 return {entry:{vendor:idOf(entry?.vendor??vendor),stage:"ready",acceptedAt:entry?.acceptedAt||acceptedAt||null,startedAt:entry?.startedAt||null,packedAt:entry?.packedAt||now,readyAt:now,promisedMin:entry?.promisedMin||null}};
}

// The order as a whole: the earliest step any shop is at, how many shops are ready, when it should be ready, whether a shop is running late.
export function prepSummary(order,now=new Date()){
 const o=plain(order);
 if(!["accepted","packed","out_for_delivery","delivered"].includes(o.status)) return null;
 const vendors=liveVendors(o);
 if(!vendors.length) return null;
 const stages=vendors.map(v=>stageOf(o,v));
 const pending=vendors.filter((_,i)=>stages[i]!=="ready");
 const eta=v=>{const e=entryFor(o,v);return e?.startedAt&&e.promisedMin?new Date(e.startedAt).getTime()+e.promisedMin*60000:null;};
 const etas=pending.map(eta).filter(x=>x!==null);
 const started=(o.prep||[]).map(p=>p.startedAt&&new Date(p.startedAt).getTime()).filter(Boolean);
 return {
  stage:STAGES[Math.min(...stages.map(rank))],
  ready:stages.length-pending.length,total:vendors.length,
  startedAt:started.length?new Date(Math.min(...started)):null,
  etaAt:etas.length?new Date(Math.max(...etas)):null,
  overdue:etas.some(x=>x<now.getTime())
 };
}

// A shop's track record: how long it really takes. Counts only orders where it used the timer.
export function prepStats(orders,vendorId){
 const rows=orders.map(o=>entryFor(o,vendorId)).filter(e=>e&&e.startedAt&&e.readyAt);
 if(!rows.length) return {count:0,avgMin:null,onTimePct:null,avgWaitMin:null};
 const min=(a,b)=>(new Date(b)-new Date(a))/60000;
 const took=rows.map(e=>min(e.startedAt,e.readyAt));
 const onTime=rows.filter(e=>e.promisedMin&&min(e.startedAt,e.readyAt)<=e.promisedMin).length;
 const waits=rows.filter(e=>e.acceptedAt).map(e=>Math.max(0,min(e.acceptedAt,e.startedAt)));
 const avg=a=>Math.round(a.reduce((s,x)=>s+x,0)/a.length*10)/10;
 return {count:rows.length,avgMin:avg(took),onTimePct:Math.round(onTime/rows.length*100),avgWaitMin:waits.length?avg(waits):null};
}

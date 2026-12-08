// Delivery slots: two-hour windows between opening and closing time (India time), for today and tomorrow.
import {OPEN_HOUR,CLOSE_HOUR} from "./delivery.js";
const IST_OFFSET_MS=5.5*60*60*1000;
export const SLOT_HOURS=2;
export const SLOT_DAYS=2; // today + tomorrow

const pad=n=>String(n).padStart(2,"0");
export const slotId=(day,startHour)=>`${day}|${startHour}`;
const istDate=d=>new Date(d.getTime()+IST_OFFSET_MS).toISOString().slice(0,10);
const startOf=(day,hour)=>new Date(new Date(`${day}T${pad(hour)}:00:00Z`).getTime()-IST_OFFSET_MS);

// All slots for the next days. Each: {id, day, startHour, endHour, start, end, past}
// `past` = already too close or gone (starts before now + leadMinutes).
export function listSlots(now=new Date(),leadMinutes=60){
 const out=[];
 for(let d=0;d<SLOT_DAYS;d++){
  const day=istDate(new Date(now.getTime()+d*86400000));
  for(let h=OPEN_HOUR;h+SLOT_HOURS<=CLOSE_HOUR;h+=SLOT_HOURS){
   const start=startOf(day,h), end=startOf(day,h+SLOT_HOURS);
   out.push({id:slotId(day,h),day,dayOffset:d,startHour:h,endHour:h+SLOT_HOURS,start,end,past:start.getTime()<now.getTime()+leadMinutes*60000});
  }
 }
 return out;
}
export const findSlot=(id,now,leadMinutes)=>listSlots(now,leadMinutes).find(s=>s.id===String(id));

// Check the slot a customer chose. Returns { slot } or { code, error }:
//  missing = nothing was chosen; gone = it does not exist, or it is too close to now / already over (it may have been fine a minute ago).
export function checkSlotChoice(id,now,leadMinutes){
 if(id===undefined||id===null||String(id).trim()==="") return {code:"missing",error:"Please choose a delivery slot"};
 const slot=findSlot(String(id).trim(),now,leadMinutes);
 if(!slot||slot.past) return {code:"gone",error:"That delivery slot is no longer available. Please choose another."};
 return {slot};
}
// Why the customer has nothing to pick: "closed" (no bookable window left, e.g. late evening or lead time), "full" (all are booked up), or "" (there is something to pick)
export function availabilityReason(openSlots,fullFlags=[]){
 if(!openSlots.length) return "closed";
 return openSlots.every((_,i)=>fullFlags[i])?"full":"";
}

// Delivery fee: free at or above `freeAbove`, otherwise base fee + extra for each additional shop.
export function deliveryFee(subtotal,vendorCount,rule){
 const base=Number(rule.baseFee)||0,extra=Number(rule.extraShopFee)||0,free=Number(rule.freeAbove)||0;
 if(!(subtotal>0)) return 0;
 if(free>0&&subtotal>=free) return 0;
 return Math.round((base+extra*Math.max(0,(vendorCount||1)-1))*100)/100;
}

// Checks the delivery-slot rules used at checkout (no database needed): node scripts/checkSlots.mjs
import {listSlots,findSlot,checkSlotChoice,availabilityReason,slotId} from "../src/utils/slots.js";
let failed=0;
const t=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const ist=(day,h,m=0)=>new Date(new Date(`${day}T${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:00Z`).getTime()-5.5*3600e3);
const LEAD=60, DAY="2026-12-01", NEXT="2026-12-02";

// 10:30 IST: the 8-10 slot is over, 10-12 is too close (lead time 60 min), 12-2 onwards can be booked
const now=ist(DAY,10,30);
t("bookable slots today at 10:30",listSlots(now,LEAD).filter(s=>!s.past&&s.day===DAY).map(s=>s.startHour),[12,14,16,18]);
t("tomorrow is fully open",listSlots(now,LEAD).filter(s=>!s.past&&s.day===NEXT).length,6);

// slot selection is required
for(const empty of [undefined,null,"","   "]) t(`nothing chosen (${JSON.stringify(empty)}) -> missing`,checkSlotChoice(empty,now,LEAD).code,"missing");
t("missing message is the helpful one",checkSlotChoice("",now,LEAD).error,"Please choose a delivery slot");
t("garbage id -> gone",checkSlotChoice("not-a-slot",now,LEAD).code,"gone");
t("a slot that already started -> gone",checkSlotChoice(slotId(DAY,8),now,LEAD).code,"gone");
t("a slot inside the lead time -> gone",checkSlotChoice(slotId(DAY,10),now,LEAD).code,"gone");
t("a valid slot passes",checkSlotChoice(slotId(DAY,12),now,LEAD).slot?.id,slotId(DAY,12));
t("a valid slot tomorrow passes",checkSlotChoice(slotId(NEXT,8),now,LEAD).slot?.id,slotId(NEXT,8));
t("valid slot with stray spaces passes",checkSlotChoice(` ${slotId(DAY,12)} `,now,LEAD).slot?.id,slotId(DAY,12));
t("beyond the booking window -> gone",checkSlotChoice(slotId("2026-12-05",12),now,LEAD).code,"gone");

// a slot that was fine when picked becomes invalid as time passes (the cart page re-checks every minute)
const picked=slotId(DAY,12);
t("slot valid at 10:30",!checkSlotChoice(picked,now,LEAD).error,true);
t("same slot invalid at 11:15 (lead time reached)",checkSlotChoice(picked,ist(DAY,11,15),LEAD).code,"gone");
t("lead boundary: starts exactly now+lead is still bookable",!checkSlotChoice(picked,ist(DAY,11,0),LEAD).error,true);

// late evening: nothing left today, tomorrow still bookable; after closing with no tomorrow it would be "closed"
const night=ist(DAY,22,0);
t("22:00: no slot today",listSlots(night,LEAD).filter(s=>!s.past&&s.day===DAY).length,0);
t("22:00: tomorrow is bookable",listSlots(night,LEAD).filter(s=>!s.past&&s.day===NEXT).length>0,true);

// why the list can be empty
t("reason: nothing open -> closed",availabilityReason([],[]),"closed");
t("reason: all full -> full",availabilityReason([{},{}],[true,true]),"full");
t("reason: one free -> none",availabilityReason([{},{}],[true,false]),"");
t("reason: no capacity limit -> none",availabilityReason([{},{}],[false,false]),"");
t("findSlot ignores unknown ids",findSlot("x",now,LEAD),undefined);
if(failed){console.error(failed+" check(s) failed");process.exit(1);}console.log("All slot checks passed");

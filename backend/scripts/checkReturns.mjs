import fs from "fs";
import {returnableItems,returnBlock,buildReturnGroups,can,presentReturn,genPickupCode,RETURN_WINDOW_DAYS,MAX_CODE_ATTEMPTS} from "../src/utils/returns.js";
let fails=0; const eq=(n,a,b)=>{ const ok=JSON.stringify(a)===JSON.stringify(b); console.log((ok?"PASS ":"FAIL ")+n+(ok?"":`  got ${JSON.stringify(a)} want ${JSON.stringify(b)}`)); if(!ok) fails++; };
const DAY=86400000, now=Date.now();
const order={_id:"o1",status:"delivered",deliveredAt:new Date(now-2*DAY),refund:{status:"none"},items:[
 {_id:"i1",product:"p1",vendor:"vA",name:"Rice",unit:"kg",quantity:3,unitPrice:60,availability:"available"},
 {_id:"i2",product:"p2",vendor:"vB",name:"Soap",unit:"pc",quantity:2,unitPrice:25.5,availability:"available"},
 {_id:"i3",product:"p3",vendor:"vA",name:"Gone",quantity:1,unitPrice:10,availability:"unavailable"}]};

// what can be returned
eq("unavailable items are not returnable",returnableItems(order).map(i=>i.id),["i1","i2"]);
eq("full quantity is open at first",returnableItems(order).map(i=>i.maxQty),[3,2]);
const earlier=[{status:"requested",items:[{orderItem:"i1",quantity:2}]},{status:"rejected",items:[{orderItem:"i2",quantity:2}]},{status:"cancelled",items:[{orderItem:"i2",quantity:1}]}];
eq("active returns use up quantity; rejected/cancelled give it back",returnableItems(order,earlier).map(i=>i.maxQty),[1,2]);
eq("a finished return still counts",returnableItems(order,[{status:"returned",items:[{orderItem:"i1",quantity:3}]}])[0].maxQty,0);

// can a return start
eq("delivered order inside the window is fine",returnBlock(order,[],now),null);
eq("not delivered is blocked",!!returnBlock({...order,status:"packed"},[],now),true);
eq("window closes after "+RETURN_WINDOW_DAYS+" days",!!returnBlock({...order,deliveredAt:new Date(now-(RETURN_WINDOW_DAYS+1)*DAY)},[],now),true);
eq("last day still allowed",returnBlock({...order,deliveredAt:new Date(now-(RETURN_WINDOW_DAYS-1)*DAY)},[],now),null);
eq("a pending whole-order refund blocks returns",!!returnBlock({...order,refund:{status:"requested"}},[],now),true);
eq("an approved whole-order refund blocks returns",!!returnBlock({...order,refund:{status:"approved"}},[],now),true);
eq("a rejected whole-order refund does not",returnBlock({...order,refund:{status:"rejected"}},[],now),null);
eq("nothing left to return is blocked",!!returnBlock(order,[{status:"requested",items:[{orderItem:"i1",quantity:3},{orderItem:"i2",quantity:2}]}],now),true);

// building the request: one return per shop
const ok=buildReturnGroups(order,[],[{id:"i1",quantity:1},{id:"i2",quantity:2}]);
eq("items are grouped per shop",ok.groups.map(g=>[g.vendor,g.items.length,g.amount]),[["vA",1,60],["vB",1,51]]);
eq("part quantity is priced",buildReturnGroups(order,[],[{id:"i1",quantity:1.5}]).groups[0].amount,90);
eq("nothing chosen",!!buildReturnGroups(order,[],[]).error,true);
eq("more than bought",!!buildReturnGroups(order,[],[{id:"i1",quantity:4}]).error,true);
eq("more than is left",!!buildReturnGroups(order,earlier,[{id:"i1",quantity:2}]).error,true);
eq("zero or junk quantity",[0,-1,"x",null].map(q=>!!buildReturnGroups(order,[],[{id:"i1",quantity:q}]).error),[true,true,true,true]);
eq("unavailable item cannot be returned",!!buildReturnGroups(order,[],[{id:"i3",quantity:1}]).error,true);
eq("unknown item id",!!buildReturnGroups(order,[],[{id:"zzz",quantity:1}]).error,true);
eq("same item twice",!!buildReturnGroups(order,[],[{id:"i1",quantity:1},{id:"i1",quantity:1}]).error,true);

// who may do what
const r={status:"requested",partner:null};
eq("shop can decide a new request",can.decide(r),true);
eq("decided request cannot be decided again",can.decide({status:"approved"}),false);
eq("customer can withdraw before pickup",[can.cancel(r),can.cancel({status:"approved",partner:null}),can.cancel({status:"approved",partner:"p"}),can.cancel({status:"picked_up"})],[true,true,false,false]);
eq("only an approved, unclaimed return can be claimed",[can.claim({status:"approved",partner:null}),can.claim({status:"approved",partner:"p"}),can.claim(r)],[true,false,false]);
eq("only the claiming partner can collect",[can.pickup({status:"approved",partner:"p1"},"p1"),can.pickup({status:"approved",partner:"p1"},"p2"),can.pickup({status:"requested",partner:"p1"},"p1")],[true,false,false]);
eq("only the same partner can hand over, after collecting",[can.handover({status:"picked_up",partner:"p1"},"p1"),can.handover({status:"picked_up",partner:"p1"},"p2"),can.handover({status:"approved",partner:"p1"},"p1")],[true,false,false]);
eq("shop confirms only after handover",[can.receive({status:"handed_over"}),can.receive({status:"picked_up"})],[true,false]);
eq("refund only after the shop has it, once",[can.refund({status:"returned",refund:{status:"none"}}),can.refund({status:"returned",refund:{status:"refunded"}}),can.refund({status:"handed_over",refund:{status:"none"}})],[true,false,false]);
eq("admin settles only failed pickups",[can.resolve({status:"pickup_failed"}),can.resolve({status:"approved"})],[true,false]);

// privacy of what each person sees
const full={status:"approved",pickupCode:"4821",pickupAttempts:2,address:"12 Park St",partner:{_id:"p1",name:"Raj",phone:"999"},customer:{_id:"c1",name:"Asha",phone:"888"},vendor:{_id:"vA",shopName:"Shop",phone:"777"},photos:[{file:"a.jpg",mime:"image/jpeg"}],check:{photos:[]},handover:{photos:[]}};
eq("customer sees the pickup code",presentReturn(full,"customer").pickupCode,"4821");
eq("shop, partner and admin never see the code",["vendor","delivery","admin"].map(x=>presentReturn(full,x,"p1").pickupCode),[undefined,undefined,undefined]);
eq("code is hidden from the customer once collected",presentReturn({...full,status:"picked_up"},"customer").pickupCode,undefined);
eq("attempt counter is never sent",presentReturn(full,"customer").pickupAttempts,undefined);
eq("shop does not get the customer's address or phone",[presentReturn(full,"vendor").address,presentReturn(full,"vendor").customer.phone],[undefined,undefined]);
eq("assigned partner gets the address",presentReturn(full,"delivery","p1").address,"12 Park St");
eq("other partners (open pool) do not get address or customer name",(x=>[x.address,x.customer.name])(presentReturn({...full,partner:null},"delivery","p9")),[undefined,""]);
eq("photo list exposes only file name and time",Object.keys(presentReturn({...full,photos:[{file:"a.jpg",mime:"image/jpeg",at:1}]},"customer").photos[0]).sort(),["at","file"]);
eq("code locks after "+MAX_CODE_ATTEMPTS+" wrong tries",presentReturn({...full,pickupAttempts:MAX_CODE_ATTEMPTS},"customer").codeLocked,true);
eq("pickup code is 4 digits",/^\d{4}$/.test(genPickupCode()),true);

// every return message exists in all three languages
const src=fs.readFileSync(new URL("../src/utils/notify.js",import.meta.url),"utf8");
const keys=[...new Set([...src.matchAll(/^\s+(return_\w+):\[/gm)].map(m=>m[1]))];
eq("13 return messages",keys.length,13);
eq("each message appears in en, mr and hi",keys.map(k=>(src.match(new RegExp("^\\s+"+k+":\\[","gm"))||[]).length),keys.map(()=>3));
if(fails){ console.log(fails+" failed"); process.exit(1); } console.log("All return checks passed");

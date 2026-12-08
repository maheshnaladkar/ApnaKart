// Checks the pickup OTP rules (no database needed): node scripts/checkPickup.mjs
import {liveVendors,handoffFor,handoffsOf,isExpired,allHandedOver,viewHandoffs,genPickupOtp,PICKUP_OTP_TTL_MS,MAX_PICKUP_ATTEMPTS} from "../src/utils/pickup.js";
let failed=0;
const t=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const now=Date.now(), min=m=>new Date(now-m*60000);
const order=(extra={})=>({deliveryPartner:"P1",items:[{vendor:"A",availability:"available"},{vendor:"A",availability:"available"},{vendor:"B",availability:"available"},{vendor:"C",availability:"unavailable"}],pickupHandoffs:[],...extra});

t("shops with live items only",liveVendors(order()),["A","B"]);
t("otp is 4 digits",/^\d{4}$/.test(genPickupOtp()),true);
let o=order({pickupHandoffs:[{vendor:"A",partner:"P1",otp:"1234",sentAt:min(1),attempts:0,confirmedAt:null}]});
t("entry found",handoffFor(o,"A")?.otp,"1234");
t("no entry for other shop",handoffFor(o,"B"),undefined);
t("one of two shops is not enough",allHandedOver(o),false);
o=order({pickupHandoffs:[{vendor:"A",partner:"P1",otp:"1",sentAt:min(1),confirmedAt:new Date()},{vendor:"B",partner:"P1",otp:"2",sentAt:min(1),confirmedAt:new Date()}]});
t("all live shops confirmed",allHandedOver(o),true);
o=order({pickupHandoffs:[{vendor:"A",partner:"P1",sentAt:min(1),confirmedAt:new Date()},{vendor:"B",partner:"OLD",sentAt:min(1),confirmedAt:new Date()}]});
t("code from an earlier partner does not count",allHandedOver(o),false);
t("old partner's entries are ignored",handoffsOf(o).length,1);
t("single shop order",allHandedOver({deliveryPartner:"P1",items:[{vendor:"A",availability:"available"}],pickupHandoffs:[{vendor:"A",partner:"P1",sentAt:min(1),confirmedAt:new Date()}]}),true);
t("no live shops is never complete",allHandedOver({deliveryPartner:"P1",items:[{vendor:"A",availability:"unavailable"}],pickupHandoffs:[]}),false);
t("fresh code is valid",isExpired({sentAt:min(5)}),false);
t("old code expired",isExpired({sentAt:min(31)}),true);
t("confirmed code never 'expired'",isExpired({sentAt:min(90),confirmedAt:new Date()}),false);

o=order({pickupHandoffs:[{vendor:"A",partner:"P1",otp:"4821",sentAt:min(2),attempts:2,confirmedAt:null},{vendor:"B",partner:"P1",otp:"9999",sentAt:min(40),attempts:0,confirmedAt:null}]});
const pv=viewHandoffs(o,"delivery"), vv=viewHandoffs(o,"vendor"), av=viewHandoffs(o,"admin"), cv=viewHandoffs(o,"customer");
t("partner sees the live code",pv.find(h=>h.vendor==="A").otp,"4821");
t("partner does not see an expired code",pv.find(h=>h.vendor==="B").otp,undefined);
t("expired flag",pv.find(h=>h.vendor==="B").expired,true);
t("attempts left",pv.find(h=>h.vendor==="A").attemptsLeft,MAX_PICKUP_ATTEMPTS-2);
t("shop never sees the code",vv.every(h=>h.otp===undefined),true);
t("admin never sees the code",av.every(h=>h.otp===undefined),true);
t("customer sees nothing",cv,[]);
t("partner never sees a confirmed code",viewHandoffs(order({pickupHandoffs:[{vendor:"A",partner:"P1",otp:"1111",sentAt:min(1),confirmedAt:new Date()}]}),"delivery")[0].otp,undefined);
t("expiry time = sent + 30 min",new Date(pv[0].expiresAt).getTime()-new Date(pv[0].sentAt).getTime(),PICKUP_OTP_TTL_MS);
if(failed){console.error(failed+" check(s) failed");process.exit(1);}console.log("All pickup checks passed");

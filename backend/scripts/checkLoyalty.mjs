// Quick checks for the reward-points rules (no database needed): npm run test:loyalty
import {maxRedeemable,pointsFor} from "../src/utils/loyalty.js";
import {recalcTotals} from "../src/utils/coupons.js";
let failed=0;
const eq=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,got,want);};
const cfg={enabled:true,earnPer100:2,pointValue:1,maxRedeemPercent:50};
eq("cap 50% of items",maxRedeemable(200,1000,cfg),100);
eq("balance is the limit",maxRedeemable(200,30,cfg),30);
eq("disabled",maxRedeemable(200,30,{...cfg,enabled:false}),0);
eq("point worth 0.5 doubles points",maxRedeemable(200,1000,{...cfg,pointValue:0.5}),200);
eq("nothing to pay",maxRedeemable(0,50,cfg),0);
eq("whole points only",maxRedeemable(99,1000,cfg),49);
eq("earn on paid amount only",pointsFor({subtotal:500,discount:50,pointsDiscount:50,pointsRule:{earnPer100:2}}),8);
eq("no rate no points",pointsFor({subtotal:500,discount:0,pointsDiscount:0,pointsRule:{earnPer100:0}}),0);
// Items drop out: points that no longer fit go back
const mk=()=>({items:[{unitPrice:100,quantity:1,vendor:"a",availability:"available"},{unitPrice:100,quantity:1,vendor:"b",availability:"unavailable"}],
 coupon:{code:""},pointsUsed:150,pointsDiscount:150,pointsRule:{pointValue:1},deliveryFee:0,feeRule:null,subtotal:300,discount:0,total:150});
const o=mk(); const back=recalcTotals(o);
eq("points returned",back,50); eq("points kept",o.pointsUsed,100); eq("total",o.total,0);
const o2=mk(); o2.items[1].availability="available"; eq("nothing returned when all fit",recalcTotals(o2),0); eq("total with points",o2.total,50);
const o3=mk(); o3.items.forEach(i=>i.availability="unavailable"); eq("all gone returns all",recalcTotals(o3),150); eq("all gone total",o3.total,0);
if(failed){console.log(failed+" check(s) failed");process.exit(1);} console.log("All reward-points checks passed");

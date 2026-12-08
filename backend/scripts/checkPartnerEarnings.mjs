// Quick checks for delivery partner earnings (no database needed): npm run test:earnings
import {payFor,orderPay,summarize,istDayStart,istWeekStart,istMonthStart} from "../src/utils/partnerEarnings.js";
let failed=0;
const eq=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const rule={partnerBasePay:25,partnerFeeShare:50};
eq("base + half the fee",payFor({deliveryFee:30},rule),40);
eq("free delivery still pays the base",payFor({deliveryFee:0},rule),25);
eq("rounds to paise",payFor({deliveryFee:33.33},{partnerBasePay:10,partnerFeeShare:33}),21); // 20.9989
eq("stored pay wins over a changed rule",orderPay({partnerPay:40,deliveryFee:30},{partnerBasePay:99,partnerFeeShare:100}),40);
eq("older order falls back to the rule",orderPay({partnerPay:null,deliveryFee:30},rule),40);
// 2026-11-29 14:59 IST is a Sunday = 09:29 UTC
const now=new Date("2026-11-29T09:29:00Z");
eq("IST day starts at 18:30 UTC the day before",istDayStart(now).toISOString(),"2026-11-28T18:30:00.000Z");
eq("week starts Monday 00:00 IST",istWeekStart(now).toISOString(),"2026-11-22T18:30:00.000Z");
eq("month starts on the 1st 00:00 IST",istMonthStart(now).toISOString(),"2026-10-31T18:30:00.000Z");
const o=(at,fee=30,extra={})=>({status:"delivered",deliveredAt:new Date(at),deliveryFee:fee,partnerPay:null,...extra});
const orders=[
 o("2026-11-29T05:00:00Z"),            // today (10:30 IST)
 o("2026-11-28T17:00:00Z"),            // 22:30 IST on the 28th = yesterday
 o("2026-11-28T19:00:00Z"),            // 00:30 IST on the 29th = today, though still the 28th in UTC
 o("2026-11-23T10:00:00Z"),            // Monday this week
 o("2026-11-21T10:00:00Z"),            // last week, same month
 o("2026-10-20T10:00:00Z"),            // last month
 {status:"cancelled",deliveredAt:null,deliveryFee:30},
 {status:"out_for_delivery",deliveredAt:null,deliveryFee:30}
];
const s=summarize(orders,[{amount:50},{amount:20}],rule,now);
eq("today counts IST midnight, not UTC",[s.deliveriesToday,s.today],[2,80]);
eq("week from Monday",[s.deliveriesWeek,s.week],[4,160]);
eq("month",[s.deliveriesMonth,s.month],[5,200]);
eq("all time ignores undelivered orders",[s.deliveriesTotal,s.total],[6,240]);
eq("paid and balance",[s.paid,s.balance],[70,170]);
eq("seven days, oldest first",[s.days.length,s.days[0].date,s.days[6].date],[7,"2026-11-23","2026-11-29"]);
eq("chart: today and yesterday",[s.days[6].amount,s.days[5].amount],[80,40]);
eq("no work yet",summarize([],[],rule,now).balance,0);
if(failed){console.log(failed+" check(s) failed");process.exit(1);} console.log("All earnings checks passed");

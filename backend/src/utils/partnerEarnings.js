import Settings from "../models/Settings.js";

export const PAY_DEFAULTS={partnerBasePay:25,partnerFeeShare:50};
export const PAY_FIELDS=Object.keys(PAY_DEFAULTS);
const money=n=>Math.round(n*100)/100;

export async function getPartnerPay(){
 const doc=await Settings.findOne({key:"partnerPay"}).lean();
 const out={...PAY_DEFAULTS};
 if(doc) for(const f of PAY_FIELDS) if(typeof doc[f]==="number") out[f]=doc[f];
 return out;
}
// What a partner earns for one delivered order: a base amount plus a share of the delivery fee the customer paid.
export const payFor=(order,rule)=>money((rule.partnerBasePay||0)+((order.deliveryFee||0)*(rule.partnerFeeShare||0))/100);
export const orderPay=(order,rule)=>typeof order.partnerPay==="number"?order.partnerPay:payFor(order,rule);

// Days are counted in Indian time (IST, UTC+5:30), whatever time zone the server runs in.
const IST=330*60000;
export const istDayStart=d=>{const t=new Date(d).getTime()+IST;return new Date(t-(((t%86400000)+86400000)%86400000)-IST);};
export function istWeekStart(d){ // Monday 00:00 IST
 const start=istDayStart(d);
 const dow=new Date(start.getTime()+IST).getUTCDay(); // 0 = Sunday
 return new Date(start.getTime()-((dow+6)%7)*86400000);
}
export function istMonthStart(d){
 const x=new Date(new Date(d).getTime()+IST);
 return new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth(),1)-IST);
}
const dayKey=d=>new Date(new Date(d).getTime()+IST).toISOString().slice(0,10);

// Earnings summary from a partner's delivered orders and the payouts already made to them.
export function summarize(orders,payouts,rule,now=new Date()){
 const t0=istDayStart(now),w0=istWeekStart(now),m0=istMonthStart(now);
 const sum={today:0,week:0,month:0,total:0,deliveriesToday:0,deliveriesWeek:0,deliveriesMonth:0,deliveriesTotal:0};
 const days=[];
 for(let i=6;i>=0;i--){const d=new Date(t0.getTime()-i*86400000);days.push({date:dayKey(d),amount:0,count:0});}
 const byDay=Object.fromEntries(days.map(d=>[d.date,d]));
 for(const o of orders){
  if(o.status!=="delivered"||!o.deliveredAt) continue;
  const at=new Date(o.deliveredAt),pay=orderPay(o,rule);
  sum.total+=pay;sum.deliveriesTotal++;
  if(at>=m0){sum.month+=pay;sum.deliveriesMonth++;}
  if(at>=w0){sum.week+=pay;sum.deliveriesWeek++;}
  if(at>=t0){sum.today+=pay;sum.deliveriesToday++;}
  const d=byDay[dayKey(at)];if(d){d.amount=money(d.amount+pay);d.count++;}
 }
 const paid=money(payouts.reduce((s,p)=>s+p.amount,0));
 for(const k of ["today","week","month","total"]) sum[k]=money(sum[k]);
 return {...sum,paid,balance:money(sum.total-paid),days};
}

// Quick checks for payment receipts (no database needed): npm run test:receipt
import {receiptNumber,buildReceipt,receiptEmail,businessInfo,shortId} from "../src/utils/receipt.js";
let failed=0;
const eq=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const yes=(name,c)=>eq(name,!!c,true);

const id="64f1a2b3c4d5e6f7a8b9c0d1", V1="v".repeat(23)+"1", V2="v".repeat(23)+"2";
eq("short id is the last 6 characters, upper case",shortId(id),"B9C0D1");
// 2026-11-28 20:00 UTC is 01:30 IST on the 29th
eq("receipt number uses the India date",receiptNumber(id,new Date("2026-11-28T20:00:00Z")),"GD-20261129-B9C0D1");
eq("and the previous day just before IST midnight",receiptNumber(id,new Date("2026-11-28T18:29:00Z")),"GD-20261128-B9C0D1");

const base={_id:id,createdAt:new Date("2026-11-29T05:00:00Z"),status:"placed",paymentMethod:"COD",paymentStatus:"pending",address:"12 MG Road, Pune",
 items:[{name:"Sugar",nameI18n:{en:"Sugar",mr:"साखर",hi:"चीनी"},unit:"",quantity:2,unitPrice:45,vendor:V1,availability:"available"},
        {name:"Tomato",nameI18n:{},unit:"kg",quantity:1.5,unitPrice:40,vendor:V2,availability:"available"},
        {name:"Milk",quantity:1,unitPrice:30,vendor:V2,availability:"unavailable"}],
 subtotal:150,discount:15,coupon:{code:"SAVE10"},pointsUsed:10,pointsDiscount:10,deliveryFee:20,total:145,
 deliverySlot:{start:new Date("2026-11-29T12:30:00Z"),end:new Date("2026-11-29T14:30:00Z")}};
const ctx={customer:{name:"Asha <b>Rao</b>",phone:"9999900000"},shops:{[V1]:"Fresh Mart",[V2]:"Veg & Co"}};
const r=buildReceipt(base,ctx);
eq("an order from before receipts existed still gets a number",r.number,"GD-20261129-B9C0D1");
eq("stored number and date win over the derived ones",buildReceipt({...base,receipt:{number:"GD-X-1",issuedAt:new Date("2026-11-29T05:01:00Z")}},ctx).number,"GD-X-1");
eq("unpaid order: pending, amount due is the total",[r.kind,r.payment.amountDue,r.payment.amountPaid],["pending",145,0]);
eq("line totals; an unavailable item costs nothing",r.items.map(i=>i.lineTotal),[90,60,0]);
eq("weight items keep fractional quantity and unit",[r.items[1].quantity,r.items[1].unit],[1.5,"kg"]);
eq("shop names are attached to items",r.items.map(i=>i.shop),["Fresh Mart","Veg & Co","Veg & Co"]);
eq("totals come from the order",[r.totals.subtotal,r.totals.discount,r.totals.pointsDiscount,r.totals.deliveryFee,r.totals.total,r.totals.couponCode],[150,15,10,20,145,"SAVE10"]);
eq("totals add up: subtotal - discount - points + fee = total",r.totals.subtotal-r.totals.discount-r.totals.pointsDiscount+r.totals.deliveryFee,r.totals.total);
eq("delivery slot is included",!!r.slot,true);
eq("no shop has confirmed yet: amount is provisional",buildReceipt({...base,items:base.items.map(i=>({...i,availability:"pending"}))},ctx).provisional,true);
eq("all confirmed: not provisional",r.provisional,false);

const paid=buildReceipt({...base,status:"delivered",paymentStatus:"paid",paidAt:new Date("2026-11-29T13:00:00Z"),deliveredAt:new Date("2026-11-29T13:00:00Z")},ctx);
eq("delivered order: PAID receipt",[paid.kind,paid.payment.amountPaid,paid.payment.amountDue,!!paid.payment.paidAt],["paid",145,0,true]);
eq("paid receipt keeps the same number",paid.number,r.number);
const refunded=buildReceipt({...base,status:"delivered",paymentStatus:"paid",paidAt:new Date(),refund:{status:"approved",amount:60,resolvedAt:new Date()}},ctx);
eq("approved refund is shown",[refunded.refund.amount,refunded.kind],[60,"paid"]);
eq("a refund request that is not approved is not shown",buildReceipt({...base,status:"delivered",paymentStatus:"paid",refund:{status:"requested",amount:60}},ctx).refund,null);
const cancelled=buildReceipt({...base,status:"cancelled",cancelReason:"Changed my mind",cancelledAt:new Date()},ctx);
eq("cancelled order: nothing paid, nothing due",[cancelled.kind,cancelled.payment.amountDue,cancelled.payment.amountPaid,cancelled.cancelled.reason],["cancelled",0,0,"Changed my mind"]);
eq("works with a mongoose-like document",buildReceipt({toObject:()=>base},ctx).number,r.number);

eq("seller defaults to ApnaKart",businessInfo({}).name,"ApnaKart");
eq("seller details from the environment",businessInfo({BUSINESS_NAME:" Ghar Traders ",BUSINESS_GSTIN:"27ABCDE1234F1Z5"}),{name:"Ghar Traders",address:"",phone:"",gstin:"27ABCDE1234F1Z5"});

// email
const en=receiptEmail(r,"en");
yes("subject has the receipt number",en.subject.includes("GD-20261129-B9C0D1"));
yes("pending email asks for cash on delivery",en.text.includes("₹145.00")&&en.text.includes("Cash on Delivery"));
yes("unavailable item is marked, not charged",en.text.includes("Milk")&&en.text.includes("Not available"));
yes("text has coupon and points lines",en.text.includes("SAVE10")&&en.text.includes("Reward points"));
yes("customer input is HTML-escaped",!en.html.includes("<b>Rao</b>")&&en.html.includes("&lt;b&gt;Rao&lt;/b&gt;"));
yes("shop name with & is escaped",en.html.includes("Veg &amp; Co"));
const mr=receiptEmail(r,"mr");
yes("Marathi email uses the Marathi product name",mr.text.includes("साखर")&&mr.text.includes("पावती"));
yes("Hindi email uses the Hindi product name",receiptEmail(r,"hi").text.includes("चीनी"));
yes("an item with no translation falls back to its name",receiptEmail(r,"hi").text.includes("Tomato"));
const pe=receiptEmail(paid,"en");
yes("paid email says paid, and has a different subject",pe.text.includes("Paid")&&pe.subject.toLowerCase().includes("payment received")&&!pe.text.includes("Amount due"));
yes("unknown language falls back to English",receiptEmail(r,"fr").text.includes("Items total"));
yes("free delivery is shown as Free",receiptEmail(buildReceipt({...base,deliveryFee:0,total:125},ctx),"en").text.includes("Delivery fee: Free"));
if(failed){console.log(failed+" check(s) failed");process.exit(1);} console.log("All receipt checks passed");

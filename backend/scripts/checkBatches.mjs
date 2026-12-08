import fs from "fs";
import {parseBatch,batchState,planFEFO,earliestSellableExpiry,sliceAllocations,summarize,autoBatchNo,keyOf,WARN_DAYS,addDays} from "../src/utils/batchRules.js";
import {todayIST} from "../src/utils/freshness.js";
let fails=0; const eq=(n,a,b)=>{ const ok=JSON.stringify(a)===JSON.stringify(b); console.log((ok?"PASS ":"FAIL ")+n+(ok?"":`  got ${JSON.stringify(a)} want ${JSON.stringify(b)}`)); if(!ok) fails++; };
const now=new Date("2026-12-03T06:00:00Z"); const today=todayIST(now); // 2026-12-03 in India
const d=n=>addDays(today,n);

// ---- the form
const ok=parseBatch({batchNo:" B-101 ",mfgDate:d(-10),expiryDate:d(60),quantity:"24",costPrice:"12.345",note:"  from <b>Amul</b> "},{create:true,now});
eq("a good batch is accepted and tidied",ok.value,{batchNo:"B-101",mfgDate:d(-10),expiryDate:d(60),costPrice:12.35,note:"from b Amul /b",quantity:24});
eq("batch number may be left blank (made for you)",parseBatch({quantity:5},{create:true,now}).value.batchNo,"");
eq("no dates is fine (does not expire)",parseBatch({quantity:5},{create:true,now}).value.expiryDate,null);
eq("dd/mm/yyyy dates are understood",parseBatch({expiryDate:"31/12/2026",quantity:1},{create:true,now}).value.expiryDate,"2026-12-31");
const bad=(n,b,o={})=>eq(n,!!parseBatch(b,{create:true,now,...o}).error,true);
bad("expired stock cannot be received",{expiryDate:d(-1),quantity:1});
bad("manufactured in the future",{mfgDate:d(1),quantity:1});
bad("not a date",{expiryDate:"soon",quantity:1});
bad("impossible date",{expiryDate:"2027-02-31",quantity:1});
bad("too far ahead",{expiryDate:d(366*6),quantity:1});
bad("quantity missing",{});
bad("quantity zero or negative",{quantity:0});
bad("quantity not a number",{quantity:"lots"});
bad("quantity absurd",{quantity:2000000});
bad("fraction for a counted product",{quantity:1.5});
eq("fraction is fine for a product sold by weight",parseBatch({quantity:1.5},{create:true,soldByWeight:true,now}).value.quantity,1.5);
bad("odd batch number characters",{batchNo:"<script>",quantity:1});
bad("batch number too long",{batchNo:"x".repeat(31),quantity:1});
bad("negative cost",{costPrice:-1,quantity:1});
// editing
const cur={expiryDate:d(2)};
eq("editing keeps a date even if it is the batch's own",!!parseBatch({batchNo:"A",expiryDate:d(2)},{current:cur,now}).error,false);
eq("editing cannot move the date into the past",!!parseBatch({batchNo:"A",expiryDate:d(-3)},{current:cur,now}).error,true);
eq("editing needs a batch number",!!parseBatch({batchNo:"",expiryDate:d(2)},{current:cur,now}).error,true);
eq("editing never takes a quantity",parseBatch({batchNo:"A",quantity:99},{current:cur,now}).value.quantity,undefined);
eq("batch numbers compare ignoring case and spaces at the ends",keyOf(" B-1 "),keyOf("b-1"));
eq("auto number",autoBatchNo(2,now),"B261203-2");

// ---- where a batch stands
const B=(o)=>({status:"active",remaining:10,quantity:10,receivedAt:"2026-11-01",batchNo:"x",...o});
eq("no expiry",batchState(B({}),now).state,"no_expiry");
eq("fresh",batchState(B({expiryDate:d(40)}),now),{state:"fresh",daysLeft:40});
eq("soon = within "+WARN_DAYS+" days (last day counts)",[batchState(B({expiryDate:d(WARN_DAYS)}),now).state,batchState(B({expiryDate:d(WARN_DAYS+1)}),now).state],["soon","fresh"]);
eq("expires today is still sellable (soon, 0 days)",batchState(B({expiryDate:d(0)}),now),{state:"soon",daysLeft:0});
eq("yesterday = expired, waiting for the sweep",batchState(B({expiryDate:d(-1)}),now).state,"expired");
eq("swept batch is removed",batchState(B({expiryDate:d(-1),status:"expired",remaining:0}),now).state,"removed");
eq("used-up batch is empty",batchState(B({remaining:0,expiryDate:d(5)}),now).state,"empty");

// ---- first expiry, first out
const ids=(r)=>r.allocations.map(a=>[a.batch,a.take]);
const pool=[B({_id:"late",expiryDate:d(90),remaining:10}),B({_id:"early",expiryDate:d(5),remaining:4}),B({_id:"none",remaining:50}),B({_id:"mid",expiryDate:d(30),remaining:10})];
eq("takes the earliest expiry first, undated last",ids(planFEFO(pool,18,today)),[["early",4],["mid",10],["late",4]]);
eq("a small order comes from one batch",ids(planFEFO(pool,3,today)),[["early",3]]);
eq("undated stock is used last",ids(planFEFO(pool,30,today)).slice(-1),[["none",6]]);
eq("reports what the batches cannot cover",planFEFO(pool,100,today).short,100-74);
eq("expired, empty and removed batches are never used",ids(planFEFO([B({_id:"old",expiryDate:d(-1)}),B({_id:"zero",remaining:0}),B({_id:"gone",status:"expired"}),B({_id:"ok",expiryDate:d(1)})],5,today)),[["ok",5]]);
eq("same expiry: the batch received first goes first",ids(planFEFO([B({_id:"b",expiryDate:d(9),receivedAt:"2026-11-10"}),B({_id:"a",expiryDate:d(9),receivedAt:"2026-11-02"})],1,today)),[["a",1]]);
eq("fractions for weight products add up",ids(planFEFO([B({_id:"w",remaining:2.5,expiryDate:d(3)}),B({_id:"w2",remaining:5,expiryDate:d(4)})],3.25,today)),[["w",2.5],["w2",0.75]]);
eq("nothing asked, nothing taken",ids(planFEFO(pool,0,today)),[]);

// ---- the product's own expiry follows its soonest sellable batch
eq("product date = soonest sellable batch",earliestSellableExpiry(pool,today),d(5));
eq("expired and empty batches do not count",earliestSellableExpiry([B({expiryDate:d(-2)}),B({expiryDate:d(4),remaining:0}),B({expiryDate:d(20)})],today),d(20));
eq("only undated batches: no product date",earliestSellableExpiry([B({})],today),null);
eq("no batches: no product date",earliestSellableExpiry([],today),null);

// ---- putting units back after a return
const al=[{batch:"a",quantity:3},{batch:"b",quantity:5}];
eq("a part return comes out of the first batch",sliceAllocations(al,2),[{batch:"a",quantity:2}]);
eq("a bigger return spans batches",sliceAllocations(al,6),[{batch:"a",quantity:3},{batch:"b",quantity:3}]);
eq("more than allocated is capped",sliceAllocations(al,20).map(a=>a.quantity),[3,5]);
eq("no batches, nothing to slice",sliceAllocations([],3),[]);

// ---- dashboard numbers
const rows=[
 {batch:B({expiryDate:d(-1),remaining:2}),price:10},   // expired, not swept
 {batch:B({expiryDate:d(2),remaining:5}),price:20},    // soon
 {batch:B({expiryDate:d(20),remaining:4}),price:5},    // this month
 {batch:B({expiryDate:d(200),remaining:6}),price:1},   // fine
 {batch:B({remaining:7}),price:2},                     // no expiry
 {batch:B({remaining:0,expiryDate:d(2)}),price:99},    // empty: ignored
 {batch:B({status:"expired",remaining:0}),price:99}];  // removed: ignored
const s=summarize(rows,now);
eq("totals ignore empty and removed batches",[s.batches,s.units],[5,24]);
eq("expired waiting for removal",s.expired,{batches:1,units:2,value:20});
eq("expiring within 7 days",s.soon,{batches:1,units:5,value:100});
eq("expiring within 30 days includes the soon ones",s.month,{batches:2,units:9,value:120});
eq("undated stock counted separately",s.noExpiry,{batches:1,units:7});

// ---- wiring: messages in all languages, and no manual expiry on batch products
const n=fs.readFileSync(new URL("../src/utils/notify.js",import.meta.url),"utf8");
eq("batch messages exist in en, mr and hi",["batch_expiring","batch_expired"].map(k=>(n.match(new RegExp("^\\s+"+k+":\\[","gm"))||[]).length),[3,3]);
const pr=fs.readFileSync(new URL("../src/routes/productRoutes.js",import.meta.url),"utf8");
eq("typed expiry date is ignored for batch products",pr.includes("&&!product.batchTracked"),true);
const ea=fs.readFileSync(new URL("../src/utils/expiryAlerts.js",import.meta.url),"utf8");
eq("product-level alerts skip batch products (no double warnings)",ea.includes("batchTracked: { $ne: true }"),true);
const orr=fs.readFileSync(new URL("../src/routes/orderRoutes.js",import.meta.url),"utf8");
eq("orders take from batches and give back to them",[orr.includes("allocateFEFO("),orr.includes("restoreOrderStock(order)"),orr.includes("restoreItemStock(it)"),orr.includes("releaseAllocations(r.batches)")],[true,true,true,true]);
eq("customers never see batch details",orr.includes('["admin","vendor"].includes(role)) o.items'),true);
if(fails){ console.log(fails+" failed"); process.exit(1); } console.log("All batch checks passed");

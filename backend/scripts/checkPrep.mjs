// Checks the order preparation timer rules (no database needed): node scripts/checkPrep.mjs
import {STAGES,stageOf,advance,skipToReady,cleanMinutes,prepSummary,prepStats,entryFor} from "../src/utils/prep.js";
let failed=0;
const t=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const T0=new Date("2026-12-03T06:00:00Z"), min=n=>new Date(T0.getTime()+n*60000);
const item=v=>({vendor:v,availability:"available"});
const order=(vendors,extra={})=>({_id:"o1",status:"accepted",items:vendors.map(item),prep:[],...extra});

t("four steps",STAGES,["accepted","preparing","packed","ready"]);
// minutes
t("blank -> default",cleanMinutes("").value,15);
t("custom minutes",cleanMinutes("25").value,25);
for(const bad of [0,-5,241,1.5,"abc",NaN]) t(`bad minutes ${bad}`,!!cleanMinutes(bad).error,true);
t("limits are allowed",[cleanMinutes(1).value,cleanMinutes(240).value],[1,240]);

// stepping
let e=advance(null,"preparing",{now:T0,minutes:20,vendor:"v1",acceptedAt:min(-3)}).entry;
t("start preparing stores start, promise and acceptance",[e.stage,e.promisedMin,e.startedAt===T0,e.acceptedAt.getTime()===min(-3).getTime()],["preparing",20,true,true]);
t("cannot skip to ready",advance(e,"ready",{now:min(5)}).error,"Do the steps in order: preparing, packed, ready for pickup");
t("cannot repeat a step",advance(e,"preparing",{now:min(5)}).error,"This step is already done");
t("cannot go back",advance({...e,stage:"packed"},"preparing",{now:min(5)}).error,"This step is already done");
t("cannot jump from nothing to packed",advance(null,"packed",{now:T0,vendor:"v1"}).error,"Do the steps in order: preparing, packed, ready for pickup");
t("'accepted' is not a step you take",advance(null,"accepted",{vendor:"v1"}).error,"Invalid preparation step");
t("garbage step",advance(null,"cooking",{vendor:"v1"}).error,"Invalid preparation step");
t("bad minutes block starting",advance(null,"preparing",{minutes:999,vendor:"v1"}).error,"Preparation time must be between 1 and 240 minutes");
t("shop default is used when no minutes given",advance(null,"preparing",{now:T0,defaultMin:30,vendor:"v1"}).entry.promisedMin,30);
const packed=advance(e,"packed",{now:min(12)}).entry, ready=advance(packed,"ready",{now:min(14)}).entry;
t("packed then ready keep earlier times",[packed.stage,packed.startedAt===T0,ready.stage,ready.packedAt.getTime()===min(12).getTime(),ready.readyAt.getTime()===min(14).getTime()],["packed",true,"ready",true,true]);
t("promise survives later steps",ready.promisedMin,20);

// skipping the timer
const sk=skipToReady(null,{now:min(3),vendor:"v1",acceptedAt:min(-1)}).entry;
t("skip goes straight to ready without inventing a start time",[sk.stage,sk.startedAt,sk.readyAt.getTime()===min(3).getTime()],["ready",null,true]);
t("skip keeps a start that was recorded",skipToReady(e,{now:min(9)}).entry.startedAt===T0,true);
t("cannot skip twice",skipToReady(ready,{now:min(20)}).error,"This step is already done");
t("skipped orders stay out of the statistics",prepStats([order(["v1"],{prep:[sk]})],"v1").count,0);

// stage of a shop, including old orders
t("no entry yet -> accepted",stageOf(order(["v1"]),"v1"),"accepted");
t("old packed order counts as ready",stageOf(order(["v1"],{status:"packed"}),"v1"),"ready");
t("old delivered order counts as ready",stageOf(order(["v1"],{status:"delivered"}),"v1"),"ready");
t("entry wins",stageOf(order(["v1"],{prep:[e]}),"v1"),"preparing");
t("vendor ids may be objects",entryFor(order(["v1"],{prep:[{...e,vendor:{_id:"v1"}}]}),"v1")!==null,true);

// summary
t("placed orders have no summary",prepSummary(order(["v1"],{status:"placed"})),null);
t("cancelled orders have no summary",prepSummary(order(["v1"],{status:"cancelled"})),null);
t("nothing started yet",prepSummary(order(["v1","v2"]),T0),{stage:"accepted",ready:0,total:2,startedAt:null,etaAt:null,overdue:false});
const two=order(["v1","v2"],{prep:[{...ready,vendor:"v1"},{...e,vendor:"v2"}]});
const s=prepSummary(two,min(15));
t("two shops: slowest shop sets the stage",[s.stage,s.ready,s.total],["preparing",1,2]);
t("ready time = when the slowest shop expects to finish",s.etaAt.getTime(),min(20).getTime());
t("not overdue before the promise",s.overdue,false);
t("overdue after the promise",prepSummary(two,min(21)).overdue,true);
t("a ready shop is never overdue",prepSummary(order(["v1"],{prep:[ready]}),min(500)).overdue,false);
t("all ready -> stage ready",prepSummary(order(["v1"],{prep:[ready]}),min(15)).stage,"ready");
t("shops with only unavailable items are ignored",prepSummary({...order(["v1"]),items:[item("v1"),{vendor:"v2",availability:"unavailable"}]},T0).total,1);
t("order that left the shop counts as ready",prepSummary(order(["v1"],{status:"out_for_delivery"}),T0).stage,"ready");

// stats
const done=(start,took,promised,wait=2)=>order(["v1"],{prep:[{vendor:"v1",stage:"ready",acceptedAt:min(start-wait),startedAt:min(start),readyAt:min(start+took),promisedMin:promised}]});
t("no data",prepStats([order(["v1"])],"v1"),{count:0,avgMin:null,onTimePct:null,avgWaitMin:null});
const st=prepStats([done(0,10,15),done(0,20,15),done(0,15,15,4),order(["v1"])],"v1");
t("average prep time",st.avgMin,15);
t("on time = ready within the promise (10 and 15 yes, 20 no)",st.onTimePct,67);
t("average wait before starting",st.avgWaitMin,2.7);
t("only counts the shop asked about",prepStats([done(0,10,15)],"v9").count,0);
if(failed){console.error(failed+" check(s) failed");process.exit(1);}console.log("All preparation timer checks passed");

// Checks the route-optimization rules (no database needed): node scripts/checkRouting.mjs
import {planRoute,mapsRouteUrl,MAX_EXACT} from "../src/utils/routing.js";
import {haversineKm,ROAD_FACTOR,SPEED_KMH,HANDOVER_MIN} from "../src/utils/geo.js";
let failed=0;
const t=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const NOW=new Date("2026-12-03T06:00:00Z");
const at=(dLat,dLng=0)=>({lat:18.5+dLat,lng:73.85+dLng}); // 0.01 degree of latitude is about 1.1 km
const drop=(id,p,deadlineMin=null,extra={})=>({key:"d:"+id,kind:"drop",orderId:id,point:p,deadline:deadlineMin===null?null:NOW.getTime()+deadlineMin*60000,needs:extra.needs||[],...extra});
const pick=(id,shop,p)=>({key:`p:${id}:${shop}`,kind:"pickup",orderId:id,point:p,deadline:null,needs:[]});
const keys=r=>r.stops.map(s=>s.key);

// 1. drops on a line, given in a bad order, partner at one end
const line=planRoute({start:at(0),stops:[drop("C",at(0.06)),drop("A",at(0.01)),drop("B",at(0.03))],now:NOW});
t("visits the drops nearest-first along the line",keys(line),["d:A","d:B","d:C"]);
t("reports kilometres saved against the given order",line.savedKm>0,true);
t("total km is the road distance of the legs",line.totalKm,Math.round((haversineKm(at(0),at(0.06))*ROAD_FACTOR)*10)/10);
t("minutes = driving time + a handover per stop",line.totalMinutes,Math.ceil(haversineKm(at(0),at(0.06))*ROAD_FACTOR/SPEED_KMH*60+3*HANDOVER_MIN));
t("a leg's ETA grows along the route",line.stops.map(s=>s.arriveInMin).every((m,i,a)=>i===0||m>a[i-1]),true);

// 2. a shop is always visited before its own drop, even when the drop is closer
const far=planRoute({start:at(0),stops:[drop("X",at(0.01),null,{needs:["p:X:shop"]}),pick("X","shop",at(0.08))],now:NOW});
t("pickup comes before its drop",keys(far),["p:X:shop","d:X"]);
const two=planRoute({start:at(0),stops:[drop("X",at(0.01),null,{needs:["p:X:s1","p:X:s2"]}),pick("X","s1",at(0.05)),pick("X","s2",at(0.02))],now:NOW});
t("every shop of an order before its drop",keys(two),["p:X:s2","p:X:s1","d:X"]);
t("another order's drop can be done on the way",keys(planRoute({start:at(0),stops:[drop("Y",at(0.015)),drop("X",at(0.06),null,{needs:["p:X:s"]}),pick("X","s",at(0.01))],now:NOW})),["p:X:s","d:Y","d:X"]);

// 3. stops without a map pin are listed, not lost
const un=planRoute({start:at(0),stops:[drop("A",at(0.01)),drop("Z",null),{key:"p:Z:s",kind:"pickup",orderId:"Z",point:{lat:null,lng:null},needs:[]}],now:NOW});
t("only pinned stops are planned",keys(un),["d:A"]);
t("unpinned stops come back",un.unrouted.map(s=>s.key).sort(),["d:Z","p:Z:s"]);

// 4. a tight delivery slot beats a shorter route
const tight=planRoute({start:at(0),stops:[drop("near",at(0.02),240),drop("far",at(0.05),24)],now:NOW});
t("the drop that is about to be late goes first",keys(tight),["d:far","d:near"]);
t("an unavoidable lateness is flagged",tight.stops.some(s=>s.late),false);
const impossible=planRoute({start:at(0),stops:[drop("far",at(0.2),5)],now:NOW});
t("a drop that cannot make its slot is flagged late",[impossible.stops[0].late,impossible.stops[0].lateByMin>0],[true,true]);

// 5. exact answer = best of all orders (brute force over every valid order of 6 stops, no deadlines)
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const stops=[];for(let i=0;i<3;i++){stops.push(pick("o"+i,"s",at(rnd()*0.08,rnd()*0.08)));stops.push(drop("o"+i,at(rnd()*0.08,rnd()*0.08),null,{needs:[`p:o${i}:s`]}));}
const start=at(0.04,0.04);
const minutes=seq=>{let m=0,p=start;for(const s of seq){m+=haversineKm(p,s.point)*ROAD_FACTOR/SPEED_KMH*60+HANDOVER_MIN;p=s.point;}return m;};
const perms=a=>a.length<2?[a]:a.flatMap((x,i)=>perms([...a.slice(0,i),...a.slice(i+1)]).map(r=>[x,...r]));
const valid=perms(stops).filter(p=>p.every((s,i)=>(s.needs||[]).every(k=>p.findIndex(x=>x.key===k)<i)));
const best=Math.min(...valid.map(minutes));
const plan=planRoute({start,stops,now:NOW});
t("matches the brute-force optimum",Math.abs(plan.totalMinutes-Math.ceil(best))<=1,true);
t("exact solver used for small plans",plan.exact,true);
t("not worse than the unplanned order",plan.totalKm<=plan.baselineKm,true);

// 6. no start position: the first stop is where the partner is
t("works without a start position",keys(planRoute({stops:[drop("B",at(0.02)),drop("A",at(0.0))],now:NOW})).length,2);
t("first leg is 0 km without a start",planRoute({stops:[drop("A",at(0)),drop("B",at(0.02))],now:NOW}).stops[0].legKm,0);
t("empty plan",planRoute({stops:[],now:NOW}).stops,[]);

// 7. big plans fall back to greedy but stay valid
const many=[];for(let i=0;i<8;i++){many.push(pick("m"+i,"s",at(rnd()*0.1,rnd()*0.1)));many.push(drop("m"+i,at(rnd()*0.1,rnd()*0.1),null,{needs:[`p:m${i}:s`]}));}
const big=planRoute({start,stops:many,now:NOW});
t("16 stops: greedy fallback is flagged",[many.length>MAX_EXACT,big.exact],[true,false]);
t("every stop exactly once",new Set(keys(big)).size,16);
t("pickups before drops in the greedy plan",big.stops.every((s,i)=>s.kind==="pickup"||big.stops.findIndex(x=>x.key===`p:${s.orderId}:s`)<i),true);

// 8. Google Maps link
const url=mapsRouteUrl(line.stops);
t("maps link ends at the last stop",url.includes("destination="+encodeURIComponent(`${line.stops[2].point.lat},${line.stops[2].point.lng}`)),true);
t("maps link lists the stops in between",decodeURIComponent(url.split("waypoints=")[1].split("&")[0]).split("|").length,2);
t("no stops -> no link",mapsRouteUrl([]),"");
t("at most 9 waypoints",decodeURIComponent(mapsRouteUrl(Array.from({length:14},(_,i)=>({point:at(i*0.001)}))).split("waypoints=")[1].split("&")[0]).split("|").length,9);
if(failed){console.error(failed+" check(s) failed");process.exit(1);}console.log("All routing checks passed");

import {Router} from "express";
import Product from "../models/Product.js";
import User from "../models/User.js";
import SearchHit from "../models/SearchHit.js";
import {protect,allowRoles} from "../middleware/auth.js";
import {nameFields} from "../utils/productNames.js";
import {notExpired} from "../utils/freshness.js";
import {withDeal} from "../utils/deals.js";
import {rateLimit} from "../utils/rateLimit.js";
import {escapeRegex,normalizeTerm,suggestRank,istDay} from "../utils/searchTerms.js";
import {parseArea,vendorIdsInArea} from "../utils/area.js";
import {getFooter} from "../utils/footer.js";
import {getSiteFooter} from "../utils/siteFooter.js";
const router=Router();

// Same rule the product list uses: only products a customer can see right now
const live=(now=new Date())=>({isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(now)});
const hasResults=async term=>{
 const rx=new RegExp(escapeRegex(term),"i");
 return !!(await Product.exists({...live(),$or:[...nameFields.map(f=>({[f]:rx})),{description:rx},{category:rx}]}));
};

// Footer directory (categories, search link sections, cities) as the admin set it. Public, read-only.
router.get("/footer",async(_req,res)=>{
 const f=await getFooter();
 res.set("Cache-Control","public, max-age=60");
 res.json({categories:f.categories,cities:f.cities,sections:f.sections,liveTrending:f.liveTrending});
});

// Bottom footer (link columns, social icons, company line, store links). Public, read-only.
// custom:false means the admin has not edited it, so the app shows its built-in version.
router.get("/site-footer",async(_req,res)=>{
 res.set("Cache-Control","public, max-age=60");
 res.json(await getSiteFooter());
});

// A customer ran a search (pressed Enter or picked a suggestion). Remembered only if it found products,
// so the trending list never offers a search that comes back empty.
router.post("/log",rateLimit({windowMs:60*1000,max:30}),protect,allowRoles("customer"),async(req,res)=>{
 const n=normalizeTerm(req.body?.q);
 if(!n) return res.json({recorded:false});
 if(!(await hasResults(n.term))) return res.json({recorded:false});
 try{ await SearchHit.create({term:n.term,display:n.display,user:req.user._id,day:istDay()}); }
 catch(e){ if(e.code!==11000) throw e; } // already counted today
 res.json({recorded:true});
});

// Public: the most searched terms of the last 14 days (cached for a minute).
// Each one is checked again so it still has products today.
let cache={at:0,items:[]};
router.get("/trending",async(req,res)=>{
 const limit=Math.min(30,Math.max(1,Number(req.query.limit)||20));
 if(Date.now()-cache.at>60*1000){
  const since=new Date(Date.now()-14*86400000);
  const rows=await SearchHit.aggregate([
   {$match:{createdAt:{$gte:since}}},
   {$group:{_id:"$term",n:{$sum:1},display:{$last:"$display"}}},
   {$sort:{n:-1,_id:1}},{$limit:60}
  ]);
  const ok=await Promise.all(rows.map(r=>hasResults(r._id)));
  cache={at:Date.now(),items:rows.filter((_,i)=>ok[i]).map(r=>({term:r.display,count:r.n}))};
 }
 res.json({terms:cache.items.slice(0,limit)});
});

// Public: suggestions while typing: products, shops and other people's popular searches that match.
router.get("/suggest",rateLimit({windowMs:60*1000,max:150}),async(req,res)=>{
 const raw=String(req.query.q||"").normalize("NFC").replace(/\s+/g," ").trim().slice(0,40);
 if(raw.length<2) return res.json({products:[],shops:[],terms:[]});
 const rx=new RegExp(escapeRegex(raw),"i");
 const now=new Date();
 const area=parseArea(req.query.area);
 const areaIds=area?await vendorIdsInArea(area):null; // null = every area
 const [rows,vendors,hits]=await Promise.all([
  Product.find({...live(now),...(areaIds?{vendor:{$in:areaIds}}:{}),$or:nameFields.map(f=>({[f]:rx}))}).select("name nameI18n image unit price mrp stock category groupId vendor flashPrice flashStart flashEnd soldByWeight").limit(40).lean(),
  User.find({role:"vendor",isApproved:true,isActive:true,...(areaIds?{_id:{$in:areaIds}}:{}),$or:[{shopName:rx},{name:rx}]}).select("name shopName").limit(10).lean(),
  SearchHit.aggregate([{$match:{term:{$regex:"^"+escapeRegex(raw.toLowerCase())}}},{$group:{_id:"$term",n:{$sum:1},display:{$last:"$display"}}},{$sort:{n:-1}},{$limit:4}])
 ]);
 // one row per item (sizes of a group are folded together), best matches first, in-stock before sold-out
 const seen=new Set();
 const products=rows
  .sort((a,b)=>suggestRank(a.name,raw)-suggestRank(b.name,raw)||Number(b.stock>0)-Number(a.stock>0))
  .filter(p=>{const k=p.groupId?String(p.groupId):p.name.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true;})
  .slice(0,6)
  .map(p=>{const d=withDeal(p,now); return {_id:p._id,name:p.name,nameI18n:p.nameI18n,image:p.image||"",unit:p.unit||"",price:d.price,category:p.category,inStock:p.stock>0};});
 const withStock=await Promise.all(vendors.map(async v=>(await Product.exists({...live(now),vendor:v._id}))?{id:v._id,name:v.shopName||v.name}:null));
 res.json({
  products,
  shops:withStock.filter(Boolean).slice(0,3),
  terms:hits.map(h=>h.display).filter(t=>t.toLowerCase()!==raw.toLowerCase())
 });
});
export default router;

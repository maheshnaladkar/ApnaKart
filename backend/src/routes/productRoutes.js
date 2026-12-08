import {Router} from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import {DEFAULT_CATEGORIES,APPROVED,isUsableCategory,subcategoryMap,pickSub} from "../utils/categories.js";
import {uploadImage,uploadSheet,removeUpload} from "../utils/upload.js";
import {parseCsv,parseXlsx,mapHeaders,parseNumber,TEMPLATE_CSV} from "../utils/bulkImport.js";
import {WEIGHT_STEPS,normalizeStock} from "../utils/qty.js";
import {protect,allowRoles,requireApproved} from "../middleware/auth.js";
import {resolveNames,providedNames,translateName,nameFields} from "../utils/productNames.js";
import {nameRegex,buildComparison} from "../utils/compare.js";
import {parseExpiry,notExpired,normalizeDay,isValidDay,todayIST} from "../utils/freshness.js";
import {shopOf,isOpenNow} from "../utils/shop.js";
import {parseArea,vendorIdsInArea} from "../utils/area.js";
import {parseCost,profitOf} from "../utils/profit.js";
import {withDeal,flashLive,dayKey,dayEnd,liveExpr,LIMITS,MAX_FLASH_HOURS,MIN_FLASH_MINUTES,MAX_SCHEDULE_DAYS} from "../utils/deals.js";
const router=Router();
const upload=uploadImage;
// A vendor may use a built-in category or one the admin has approved (their own or another shop's).
// Returns { name } with the category's canonical spelling (so "dairy" is stored as "Dairy"), or { error }.
async function canonicalCategory(vendorId,name){
 const clean=String(name||"").trim().replace(/\s+/g," ");
 if(!clean) return {error:"Unknown category"};
 const builtIn=DEFAULT_CATEGORIES.find(c=>c.toLowerCase()===clean.toLowerCase());
 if(builtIn) return {name:builtIn};
 const key=clean.toLowerCase();
 const approved=await Category.findOne({nameKey:key,...APPROVED}).sort({createdAt:1}).select("name");
 if(approved) return {name:approved.name};
 const own=await Category.findOne({vendor:vendorId,nameKey:key}).select("status");
 if(own) return {error:own.status==="rejected"?"This category was not approved by the admin":"This category is waiting for admin approval"};
 return {error:"Unknown category"};
}
// Old price (MRP): blank = none. Returns { value } or { error }; it must be higher than the selling price.
function parseMrp(raw,price){
 if(raw===undefined||raw===null||String(raw).trim()==="") return {value:0};
 const n=Number(raw);
 if(!Number.isFinite(n)||n<0) return {error:"Old price must be a valid number"};
 if(n===0) return {value:0};
 if(n<=price) return {error:"Old price must be higher than the selling price"};
 return {value:n};
}
// Unit fields from a request body. `cur` = the product's present values when editing.
function parseUnits(b,cur={}){
 const byWeight=b.soldByWeight===undefined?!!cur.soldByWeight:(b.soldByWeight===true||b.soldByWeight==="true");
 let unit=b.unit===undefined?(cur.unit||""):String(b.unit).trim().replace(/\s+/g," ");
 if(unit.length>20) return {error:"Unit must be 20 characters or fewer"};
 if(byWeight&&!unit) unit="kg";
 let step=cur.weightStep||0.25;
 if(b.weightStep!==undefined&&b.weightStep!==""){ step=Number(b.weightStep); if(!WEIGHT_STEPS.includes(step)) return {error:"Weight step must be 0.25, 0.5 or 1"}; }
 return {value:{unit,soldByWeight:byWeight,weightStep:step}};
}
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");

// Public catalogue with search + filters:
// ?q=milk&category=Dairy&minPrice=10&maxPrice=100&inStock=1&onSale=1&sort=priceAsc|priceDesc|new
// Prices, the price filter, "on offer" and the price sort all use the price customers pay RIGHT NOW (a running flash sale counts).
// Pinned products come first in the default order (admin pins before vendor pins).
// Preview of a product name in English, Marathi and Hindi (used by the "add product" form). The vendor can change the result.
router.get("/translate-name",protect,allowRoles("vendor","admin"),async(req,res)=>{
 const name=String(req.query.name||"").trim().slice(0,120);
 res.json({names:name?await translateName(name):{en:"",mr:"",hi:""}});
});

router.get("/",async(req,res)=>{
 const {q,category,minPrice,maxPrice,inStock,sort,vendor,onSale,subcategory}=req.query;
 const now=new Date();
 const match={isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(now)}; // expired products are never shown
 if(vendor&&/^[a-f\d]{24}$/i.test(String(vendor))) match.vendor=new mongoose.Types.ObjectId(String(vendor));
 // Only shops in the customer's area (a city or a 6-digit pincode)
 const area=parseArea(req.query.area);
 if(area){
  const ids=await vendorIdsInArea(area);
  if(match.vendor){ if(!ids.some(i=>String(i)===String(match.vendor))) return res.json({products:[]}); }
  else match.vendor={$in:ids};
 }
 if(q&&String(q).trim()){
  const rx=new RegExp(escapeRegex(String(q).trim().slice(0,60)),"i");
  match.$or=[...nameFields.map(f=>({[f]:rx})),{description:rx},{category:rx}]; // matches the name in any language
 }
 if(category&&category!=="all") match.category=String(category);
 if(subcategory&&String(subcategory).trim()) match.subcategory=String(subcategory).trim();
 if(inStock==="1"||inStock==="true") match.stock={$gt:0};
 const price={};
 if(minPrice!==undefined&&minPrice!==""&&!isNaN(Number(minPrice))) price.$gte=Number(minPrice);
 if(maxPrice!==undefined&&maxPrice!==""&&!isNaN(Number(maxPrice))) price.$lte=Number(maxPrice);
 const after={};
 if(Object.keys(price).length) after._now=price;
 if(onSale==="1"||onSale==="true") after._sale=true; // only products showing an old price (MRP or running flash sale)
 const sortBy=sort==="priceAsc"?{_now:1,_id:1}:sort==="priceDesc"?{_now:-1,_id:1}:{pinRank:-1,pinnedAt:-1,createdAt:-1,_id:1};
 const pipeline=[
  {$match:match},
  {$addFields:{_live:liveExpr(now)}},
  {$addFields:{_now:{$cond:["$_live","$flashPrice","$price"]},_sale:{$or:["$_live",{$gt:["$mrp","$price"]}]}}}
 ];
 if(Object.keys(after).length) pipeline.push({$match:after});
 pipeline.push({$sort:sortBy},{$limit:200},{$project:{_live:0,_now:0,_sale:0,costPrice:0}});
 const rows=await Product.aggregate(pipeline);
 await Product.populate(rows,{path:"vendor",select:"name shopName"});
 res.json({products:rows.map(p=>withDeal(p,now))});
});

// Compare prices between shops: the same product (same name and size) in every shop that sells it.
// One row per shop with the price customers pay right now (a running flash sale counts), the stock and whether the shop is open.
// Cheapest = the lowest price among shops that have it in stock.
router.get("/:id/compare",async(req,res)=>{
 if(!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({message:"Product not found"});
 const base=await Product.findOne({_id:req.params.id,isActive:true,isDeleted:{$ne:true},expiryDate:notExpired()}).populate("vendor","name shopName shop ratingAvg ratingCount isApproved isActive role");
 if(!base) return res.status(404).json({message:"Product not found"});
 const names=[...new Set([base.name,...nameFields.map(f=>f==="name"?null:base.get(f)),].filter(Boolean))];
 const rxs=[...new Set(names.map(nameRegex).filter(Boolean))].map(r=>new RegExp(r,"i"));
 const now=new Date();
 const rows=rxs.length?await Product.find({isActive:true,isDeleted:{$ne:true},expiryDate:notExpired(now),soldByWeight:!!base.soldByWeight,$or:rxs.flatMap(rx=>nameFields.map(f=>({[f]:rx})))}).limit(300).populate("vendor","name shopName shop ratingAvg ratingCount isApproved isActive role"):[];
 const live=p=>p.vendor&&p.vendor.role==="vendor"&&p.vendor.isApproved&&p.vendor.isActive!==false;
 const {offers,summary}=buildComparison(base.toObject(),rows.filter(live).map(p=>p.toObject()),{now,openNow:v=>isOpenNow(shopOf(v),now)});
 const you=offers.find(o=>o.productId===String(base._id));
 res.json({product:{_id:base._id,name:base.name,nameI18n:base.nameI18n,unit:base.unit||"",soldByWeight:!!base.soldByWeight,image:base.image||""},offers,summary,yourOfferId:you?you.productId:null});
});

// Deals page data: running flash sales (ending soonest first), today's deals of the day, pinned products and
// every other discounted product (biggest % off first). `serverTime` lets the browser's countdown ignore a wrong clock.
router.get("/deals",async(_req,res)=>{
 const now=new Date();
 const base={isActive:true,isDeleted:{$ne:true},stock:{$gt:0},expiryDate:notExpired(now)};
 const pop=q=>q.populate("vendor","name shopName");
 const [flashRows,dotdRows,pinRows,saleRows]=await Promise.all([
  pop(Product.find({...base,flashPrice:{$gt:0},flashEnd:{$gt:now},$or:[{flashStart:null},{flashStart:{$lte:now}}]}).sort({flashEnd:1}).limit(60)),
  pop(Product.find({...base,dealDay:dayKey(now)}).sort({dealRank:-1,updatedAt:-1}).limit(30)),
  pop(Product.find({...base,pinRank:{$gt:0}}).sort({pinRank:-1,pinnedAt:-1}).limit(30)),
  pop(Product.find({...base,$expr:{$gt:["$mrp","$price"]}}).limit(200))
 ]);
 const flash=flashRows.filter(p=>flashLive(p,now)).map(p=>withDeal(p,now));
 const taken=new Set(flash.map(p=>String(p._id)));
 const off=p=>(p.mrp>p.price?(p.mrp-p.price)/p.mrp:0);
 const deals=saleRows.map(p=>withDeal(p,now)).filter(p=>!taken.has(String(p._id))).sort((a,b)=>off(b)-off(a)).slice(0,20);
 res.json({
  serverTime:now,
  dealEndsAt:dayEnd(now),
  flash:flash.slice(0,30),
  dealOfDay:dotdRows.map(p=>withDeal(p,now)),
  featured:pinRows.map(p=>withDeal(p,now)),
  deals
 });
});

// Marketplace catalogue for staff, always with the vendor's store name.
// Admin: every product incl. hidden ones. Vendor: other shops' visible products.
// ?q=&category=&vendor=<id>
router.get("/catalog",protect,allowRoles("admin","vendor"),requireApproved,async(req,res)=>{
 const {q,category,vendor}=req.query;
 const filter={isDeleted:{$ne:true}};
 if(req.user.role==="vendor"){ filter.isActive=true; filter.vendor={$ne:req.user._id}; filter.expiryDate=notExpired(); }
 else if(vendor&&/^[a-f\d]{24}$/i.test(String(vendor))) filter.vendor=vendor;
 if(q&&String(q).trim()){
  const rx=new RegExp(escapeRegex(String(q).trim().slice(0,60)),"i");
  filter.$or=[...nameFields.map(f=>({[f]:rx})),{description:rx},{category:rx}];
 }
 if(category&&category!=="all") filter.category=String(category);
 const products=await Product.find(filter).populate("vendor","name shopName").sort({pinRank:-1,pinnedAt:-1,createdAt:-1}).limit(500);
 const now=new Date();
 res.json({products:products.map(p=>withDeal(p,now,{raw:true}))});
});

// Vendor's own catalogue (including hidden items; excluding removed ones)
router.get("/mine",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 const products=await Product.find({vendor:req.user._id,isDeleted:{$ne:true}}).select("+costPrice").sort({createdAt:-1});
 const now=new Date();
 res.json({products:products.map(p=>({...withDeal(p,now,{raw:true,cost:true}),profit:profitOf(p,now)}))});
});

// ---------- Bulk upload from CSV / Excel ----------
const MAX_BULK_ROWS=500;
router.get("/bulk/template",protect,allowRoles("vendor"),(_req,res)=>{
 res.setHeader("Content-Type","text/csv; charset=utf-8");
 res.setHeader("Content-Disposition",'attachment; filename="apnakart-products-template.csv"');
 res.send("\uFEFF"+TEMPLATE_CSV);
});
// multipart: file, dryRun=true (preview only), onDuplicate=skip|update, createCategories=true
router.post("/bulk",protect,allowRoles("vendor"),requireApproved,uploadSheet.single("file"),async(req,res)=>{
 if(!req.file) return res.status(400).json({message:"Choose a .csv or .xlsx file to upload"});
 const isXlsx=req.file.originalname.toLowerCase().endsWith(".xlsx");
 let table;
 try{ table=isXlsx?await parseXlsx(req.file.buffer):parseCsv(req.file.buffer.toString("utf8")); }
 catch(e){ return res.status(400).json({message:e.status?e.message:"Could not read this file. Check that it is a valid spreadsheet."}); }
 // Keep the sheet's own row numbers so error messages match what the vendor sees
 const numbered=table.map((cells,i)=>({n:i+1,cells})).filter(r=>r.cells.some(c=>String(c).trim()!==""));
 if(!numbered.length) return res.status(400).json({message:"The file is empty"});
 const head=numbered[0], dataRows=numbered.slice(1);
 const cols=mapHeaders(head.cells);
 const missing=["name","category","price"].filter(f=>cols[f]<0);
 if(missing.length) return res.status(400).json({message:`Missing column(s): ${missing.join(", ")}. Download the template for the expected format.`});
 if(!dataRows.length) return res.status(400).json({message:"The file has a header row but no products"});
 if(dataRows.length>MAX_BULK_ROWS) return res.status(400).json({message:`Upload at most ${MAX_BULK_ROWS} products at a time`});

 const dryRun=String(req.body.dryRun)==="true";
 const updateDupes=req.body.onDuplicate==="update";
 const createCats=String(req.body.createCategories)==="true";

 const existing=await Product.find({vendor:req.user._id,isDeleted:{$ne:true}}).select("name");
 const byName=new Map(); existing.forEach(p=>{ const k=p.name.trim().toLowerCase(); if(!byName.has(k)) byName.set(k,p._id); });
 // Usable now: built-in + every admin-approved category (any shop's). Own pending/rejected ones are tracked separately.
 const approvedCats=await Category.find(APPROVED).select("name nameKey").sort({createdAt:1});
 const catByKey=new Map(DEFAULT_CATEGORIES.map(c=>[c.toLowerCase(),c]));
 approvedCats.forEach(c=>{ if(!catByKey.has(c.nameKey)) catByKey.set(c.nameKey,c.name); });
 const ownOpen=await Category.find({vendor:req.user._id,status:{$in:["pending","rejected"]}}).select("name nameKey status");
 const ownByKey=new Map(ownOpen.map(c=>[c.nameKey,c]));

 const results=[], creates=[], updates=[], newCats=new Map(), seen=new Map();
 for(const {n,cells} of dataRows){
  const get=f=>cols[f]>=0?String(cells[cols[f]]??"").trim():"";
  const name=get("name").replace(/\s+/g," ");
  const fail=message=>results.push({row:n,name:name||"—",status:"error",message});
  if(!name) { fail("Name is missing"); continue; }
  if(name.length>120) { fail("Name is longer than 120 characters"); continue; }
  const key=name.toLowerCase();
  if(seen.has(key)) { fail(`Same product as row ${seen.get(key)} in this file`); continue; }
  const price=parseNumber(get("price"));
  if(price===null||Number.isNaN(price)||price<0||price>10000000) { fail("Price must be a number like 49 or 49.50"); continue; }
  const rawStock=cols.stock>=0?parseNumber(get("stock")):null;
  if(rawStock!==null&&(Number.isNaN(rawStock)||rawStock<0||!Number.isInteger(rawStock)||rawStock>1000000)) { fail("Stock must be a whole number, 0 or more"); continue; }
  // Old price: blank/absent = leave as is (updates) or none (new products); not higher than the price = no old price
  let mrp=null;
  if(cols.mrp>=0&&get("mrp")!==""){
   const m=parseNumber(get("mrp"));
   if(m===null||Number.isNaN(m)||m<0||m>10000000) { fail("Old price must be a number like 59 or 59.50"); continue; }
   mrp=m>price?m:0;
  }
  // Cost price (optional column): blank = none (new) / leave as is (updates)
  let cost=null;
  if(cols.cost>=0&&get("cost")!==""){
   const c=parseNumber(get("cost"));
   if(c===null||Number.isNaN(c)||c<0||c>10000000) { fail("Cost price must be a number like 40 or 40.50"); continue; }
   cost=c;
  }
  // Expiry date: blank = none (new) / leave as is (updates)
  let expiryDate=null;
  if(cols.expiry>=0&&get("expiry")!==""){
   expiryDate=normalizeDay(get("expiry"));
   if(!expiryDate) { fail("Expiry date must be like 2026-12-31 or 31/12/2026"); continue; }
   if(expiryDate<todayIST()) { fail("Expiry date is already past"); continue; }
  }
  const catRaw=get("category").replace(/\s+/g," ");
  if(!catRaw) { fail("Category is missing"); continue; }
  const catKey=catRaw.toLowerCase();
  let category=catByKey.get(catKey), awaiting=false;
  if(!category){
   const own=ownByKey.get(catKey);
   if(own&&own.status==="rejected") { fail(`Category "${own.name}" was not approved by the admin`); continue; }
   if(own){ category=own.name; awaiting=true; }
   else{
    if(!createCats) { fail(`Unknown category "${catRaw}" (tick "create new categories" to add it)`); continue; }
    if(catRaw.length>40) { fail("Category name is longer than 40 characters"); continue; }
    category=newCats.get(catKey)||catRaw; awaiting=true;
    newCats.set(catKey,category);
   }
  }
  const description=get("description").slice(0,500);
  seen.set(key,n);
  const dupId=byName.get(key);
  if(dupId){
   if(!updateDupes){ results.push({row:n,name,status:"skip",message:"Already in your shop"}); continue; }
   updates.push({id:dupId,price,mrp,cost,stock:rawStock,category,description,awaiting,expiryDate});
   results.push({row:n,name,status:"update",message:awaiting?"Will update; hidden until the category is approved":"Will update price/stock"});
  }else{
   creates.push({name,description,category,price,expiryDate,costPrice:cost,mrp:mrp||0,stock:rawStock??0,vendor:req.user._id,isActive:!awaiting,awaitingCategory:awaiting});
   results.push({row:n,name,status:"create",message:awaiting?"New product (hidden until the category is approved)":"New product"});
  }
 }

 // New categories are only submitted when a product actually uses them; those products wait hidden for approval
 const usedKeys=new Set([...creates,...updates].map(x=>x.category.toLowerCase()));
 for(const k of [...newCats.keys()]) if(!usedKeys.has(k)) newCats.delete(k);
 const hidden=[...creates,...updates].filter(x=>x.awaiting||x.awaitingCategory).length;

 if(!dryRun&&(creates.length||updates.length)){
  for(const [k,name] of newCats){
   try{ await Category.create({name,nameKey:k,vendor:req.user._id,status:"pending"}); }catch(e){ if(e.code!==11000) throw e; }
  }
  // Names in all three languages for the new products (a few at a time, so a big sheet stays quick)
  for(let i=0;i<creates.length;i+=5) await Promise.all(creates.slice(i,i+5).map(async c=>{ c.nameI18n=await resolveNames(c.name); }));
  if(creates.length) await Product.insertMany(creates);
  if(updates.length){
   await Product.bulkWrite(updates.map(u=>({updateOne:{
    filter:{_id:u.id,vendor:req.user._id},
    update:{$set:{price:u.price,category:u.category,awaitingCategory:u.awaiting,...(u.awaiting?{isActive:false}:{}),...(u.mrp!==null?{mrp:u.mrp}:{}),...(u.cost!==null?{costPrice:u.cost}:{}),...(u.stock!==null?{stock:u.stock}:{}),...(u.description?{description:u.description}:{}),...(u.expiryDate?{expiryDate:u.expiryDate,expiryAlert:""}:{})}}
   }})));
  }
 }
 results.sort((a,b)=>a.row-b.row);
 const count=st=>results.filter(r=>r.status===st).length;
 const summary={total:results.length,created:count("create"),updated:count("update"),skipped:count("skip"),failed:count("error"),newCategories:[...newCats.values()],hiddenAwaitingApproval:hidden};
 res.status(dryRun?200:201).json({dryRun,summary,rows:results});
});

router.post("/",protect,allowRoles("vendor"),requireApproved,upload.single("image"),async(req,res)=>{
 const image=req.file?`/uploads/${req.file.filename}`:"";
 const fail=(code,message)=>{removeUpload(image);return res.status(code).json({message});};
 const {name,description,category,price,stock,mrp}=req.body;
 const un=parseUnits(req.body);
 if(un.error) return fail(400,un.error);
 if(!String(name||"").trim()||!category||price===undefined||price==="") return fail(400,"Name, category and price are required");
 if(isNaN(Number(price))||Number(price)<0) return fail(400,"Price must be a valid number");
 const qty=stock===undefined||stock===""?0:Number(stock);
 if(!Number.isFinite(qty)||qty<0) return fail(400,"Stock must be a valid number");
 const old=parseMrp(mrp,Number(price));
 if(old.error) return fail(400,old.error);
 const cost=parseCost(req.body.costPrice);
 if(cost.error) return fail(400,cost.error);
 const exp=parseExpiry(req.body.expiryDate);
 if(exp.error) return fail(400,exp.error);
 const cat=await canonicalCategory(req.user._id,category);
 if(cat.error) return fail(400,cat.error);
 const sc=pickSub(await subcategoryMap(),cat.name,req.body.subcategory);
 if(sc.error) return fail(400,sc.error);

 // Extra sizes of the same item, e.g. variants=[{"unit":"1 kg","price":90,"stock":20}]
 let extra=[];
 if(req.body.variants){
  try{ extra=JSON.parse(req.body.variants); }catch{ return fail(400,"Sizes are not valid"); }
  if(!Array.isArray(extra)||extra.length>10) return fail(400,"You can add up to 10 extra sizes");
  if(extra.length&&un.value.soldByWeight) return fail(400,"Products sold by weight cannot have extra sizes");
 }
 const clean=[],units=new Set([un.value.unit.toLowerCase()]);
 for(const v of extra){
  const vu=String(v.unit||"").trim().replace(/\s+/g," ");
  if(!vu||vu.length>20) return fail(400,"Every size needs a unit (like 500 g)");
  if(units.has(vu.toLowerCase())) return fail(400,"Two sizes have the same unit");
  units.add(vu.toLowerCase());
  if(v.price===undefined||v.price===""||isNaN(Number(v.price))||Number(v.price)<0) return fail(400,"Price must be a valid number");
  const vq=v.stock===undefined||v.stock===""?0:Number(v.stock);
  if(!Number.isFinite(vq)||vq<0) return fail(400,"Stock must be a valid number");
  const vo=parseMrp(v.mrp,Number(v.price));
  if(vo.error) return fail(400,vo.error);
  const vc=parseCost(v.costPrice);
  if(vc.error) return fail(400,vc.error);
  clean.push({unit:vu,price:Number(v.price),mrp:vo.value,stock:Math.floor(vq),costPrice:vc.value});
 }
 const gid=clean.length?new mongoose.Types.ObjectId():null;
 const base={name:String(name).trim(),nameI18n:await resolveNames(String(name).trim(),providedNames(req.body)),description,category:cat.name,subcategory:sc.name,image,vendor:req.user._id,groupId:gid,expiryDate:exp.value};
 const product=await Product.create({...base,...un.value,_id:gid||undefined,price:Number(price),mrp:old.value,costPrice:cost.value,stock:normalizeStock(un.value,qty)});
 if(clean.length) await Product.insertMany(clean.map(v=>({...base,...v,weightStep:1})));
 res.status(201).json({product,profit:profitOf(product)});
});

// Edit a product: details, price, stock, visibility (isActive) and optionally a new image
router.patch("/:id",protect,allowRoles("vendor"),requireApproved,upload.single("image"),async(req,res)=>{
 const newImage=req.file?`/uploads/${req.file.filename}`:"";
 const fail=(code,message)=>{removeUpload(newImage);return res.status(code).json({message});};
 if(!mongoose.isValidObjectId(req.params.id)) return fail(404,"Product not found");
 const product=await Product.findOne({_id:req.params.id,isDeleted:{$ne:true}});
 if(!product) return fail(404,"Product not found");
 if(String(product.vendor)!==String(req.user._id)) return fail(403,"Not your product");
 const {name,description,category,price,stock,isActive,mrp}=req.body;
 const un=parseUnits(req.body,product);
 if(un.error) return fail(400,un.error);
 if(un.value.soldByWeight&&product.groupId) return fail(400,"Products sold by weight cannot have extra sizes");
 if(un.value.unit!==product.unit&&product.groupId){
  const dup=await Product.exists({groupId:product.groupId,_id:{$ne:product._id},isDeleted:{$ne:true},unit:un.value.unit});
  if(dup) return fail(400,"Two sizes have the same unit");
 }
 product.unit=un.value.unit; product.soldByWeight=un.value.soldByWeight; product.weightStep=un.value.weightStep;
 const beforeName=product.name;
 if(name!==undefined){ if(!String(name).trim()) return fail(400,"Name, category and price are required"); product.name=String(name).trim(); }
 {
  // Names in the three languages: the vendor's own wording wins; blanks are filled in (again, if the name changed)
  const given=providedNames(req.body);
  const hasGiven=Object.values(given).some(v=>v!==undefined);
  const cur=product.nameI18n||{};
  if(hasGiven||product.name!==beforeName||!(cur.en||cur.mr||cur.hi)) product.nameI18n=await resolveNames(product.name,hasGiven?given:{});
 }
 if(description!==undefined) product.description=description;
 if(category!==undefined&&category!==""&&category!==product.category){
  const cat=await canonicalCategory(req.user._id,category);
  if(cat.error) return fail(400,cat.error);
  product.category=cat.name; product.awaitingCategory=false;
  if(req.body.subcategory===undefined) product.subcategory=""; // the old sub-category belongs to the old category
 }
 if(req.body.subcategory!==undefined){
  const sc=pickSub(await subcategoryMap(),product.category,req.body.subcategory);
  if(sc.error) return fail(400,sc.error);
  product.subcategory=sc.name;
 }
 if(price!==undefined&&price!==""){
  if(isNaN(Number(price))||Number(price)<0) return fail(400,"Price must be a valid number");
  product.price=Number(price);
  // A flash price that is no longer below the regular price makes no sense: end that sale
  if(product.flashPrice>0&&product.flashPrice>=product.price){ product.flashPrice=0; product.flashStart=null; product.flashEnd=null; }
 }
 if(stock!==undefined&&stock!==""){
  if(isNaN(Number(stock))||Number(stock)<0) return fail(400,"Stock must be a valid number");
  product.stock=normalizeStock(product,stock);
 }
 else if(product.soldByWeight) product.stock=normalizeStock(product,product.stock);
 // Cost price (private): blank removes it
 if(req.body.costPrice!==undefined){ const c=parseCost(req.body.costPrice); if(c.error) return fail(400,c.error); product.costPrice=c.value; }
 // Old price is checked against the (possibly new) selling price
 if(mrp!==undefined){ const old=parseMrp(mrp,product.price); if(old.error) return fail(400,old.error); product.mrp=old.value; }
 else if(product.mrp>0&&product.mrp<=product.price) product.mrp=0; // price was raised to or past the old price
 // A product with batches takes its expiry date from them (Batches & expiry), so a typed date is ignored
 if(req.body.expiryDate!==undefined&&!product.batchTracked){ const exp=parseExpiry(req.body.expiryDate,product.expiryDate); if(exp.error) return fail(400,exp.error); if(exp.value!==product.expiryDate){ product.expiryDate=exp.value; product.expiryAlert=""; } }
 if(isActive!==undefined){
  const on=isActive===true||isActive==="true";
  if(on&&!(await isUsableCategory(product.category))) return fail(400,"This product's category is waiting for admin approval");
  product.isActive=on;
 }
 const oldImage=product.image;
 if(newImage) product.image=newImage;
 await product.save();
 // Sizes of one item share name, description, category and picture
 if(product.groupId){
  const shared={name:product.name,nameI18n:{en:product.nameI18n?.en||"",mr:product.nameI18n?.mr||"",hi:product.nameI18n?.hi||""},description:product.description,category:product.category,subcategory:product.subcategory||"",awaitingCategory:product.awaitingCategory};
  if(newImage) shared.image=newImage;
  await Product.updateMany({groupId:product.groupId,vendor:product.vendor,_id:{$ne:product._id}},{$set:shared});
 }
 if(newImage) removeUpload(oldImage);
 const fresh=await Product.findById(product._id).select("+costPrice"); // the cost is not loaded by default
 res.json({product:fresh,profit:profitOf(fresh)});
});

// Add another size (e.g. 2 kg) to an existing product. Name, description, category and picture are copied.
router.post("/:id/variant",protect,allowRoles("vendor"),requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Product not found"});
 const src=await Product.findOne({_id:req.params.id,isDeleted:{$ne:true}});
 if(!src) return res.status(404).json({message:"Product not found"});
 if(String(src.vendor)!==String(req.user._id)) return res.status(403).json({message:"Not your product"});
 if(src.soldByWeight) return res.status(400).json({message:"Products sold by weight cannot have extra sizes"});
 const unit=String(req.body.unit||"").trim().replace(/\s+/g," ");
 if(!unit||unit.length>20) return res.status(400).json({message:"Every size needs a unit (like 500 g)"});
 const {price,mrp,stock}=req.body;
 if(price===undefined||price===""||isNaN(Number(price))||Number(price)<0) return res.status(400).json({message:"Price must be a valid number"});
 const q=stock===undefined||stock===""?0:Number(stock);
 if(!Number.isFinite(q)||q<0) return res.status(400).json({message:"Stock must be a valid number"});
 const old=parseMrp(mrp,Number(price));
 if(old.error) return res.status(400).json({message:old.error});
 const cost=parseCost(req.body.costPrice);
 if(cost.error) return res.status(400).json({message:cost.error});
 const exp=req.body.expiryDate===undefined?{value:src.expiryDate}:parseExpiry(req.body.expiryDate,src.expiryDate);
 if(exp.error) return res.status(400).json({message:exp.error});
 const gid=src.groupId||src._id;
 const siblings=await Product.find({groupId:gid,isDeleted:{$ne:true}}).select("unit");
 const all=[src.unit,...siblings.map(x=>x.unit)].map(u=>(u||"").toLowerCase());
 if(all.includes(unit.toLowerCase())) return res.status(400).json({message:"Two sizes have the same unit"});
 if(!src.groupId){ src.groupId=gid; await src.save(); }
 const product=await Product.create({name:src.name,nameI18n:{en:src.nameI18n?.en||"",mr:src.nameI18n?.mr||"",hi:src.nameI18n?.hi||""},description:src.description,category:src.category,subcategory:src.subcategory||"",awaitingCategory:src.awaitingCategory,image:src.image,vendor:src.vendor,isActive:src.isActive,groupId:gid,expiryDate:exp.value,unit,price:Number(price),mrp:old.value,costPrice:cost.value,stock:Math.floor(q)});
 res.status(201).json({product,profit:profitOf(product)});
});

// Promote a product: pin it to the top (featured), make it a deal of the day, or run a flash sale.
// Vendors can promote their own products; the admin can promote any product (admin pins and deals come first).
// body: { featured?: bool, dealOfDay?: bool, flash?: null | { price, hours? , startAt?, endAt? } }  (flash null = end it)
router.patch("/:id/promo",protect,allowRoles("vendor","admin"),requireApproved,async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Product not found"});
 const product=await Product.findOne({_id:req.params.id,isDeleted:{$ne:true}});
 if(!product) return res.status(404).json({message:"Product not found"});
 const isAdmin=req.user.role==="admin";
 if(!isAdmin&&String(product.vendor)!==String(req.user._id)) return res.status(403).json({message:"Not your product"});
 const who=isAdmin?"admin":"vendor", rank=isAdmin?2:1;
 const now=new Date(), today=dayKey(now);
 const bad=message=>res.status(400).json({message});
 // Limits count what this promoter set: a vendor's own pins/deals, or everything the admin promoted
 const mine=isAdmin?{}:{vendor:req.user._id};
 const {featured,dealOfDay,flash}=req.body;

 if(featured!==undefined){
  const on=featured===true||featured==="true";
  if(on){
   if(!product.isActive) return bad("Show this product before promoting it");
   if(product.pinRank<rank){
    const used=await Product.countDocuments({...mine,pinRank:rank,isDeleted:{$ne:true},_id:{$ne:product._id}});
    if(used>=LIMITS.pin[who]) return bad(`You can pin up to ${LIMITS.pin[who]} products`);
    product.pinRank=rank; product.pinnedAt=now;
   }
  }else{
   if(product.pinRank>rank) return res.status(403).json({message:"This product was pinned by the admin"});
   product.pinRank=0; product.pinnedAt=null;
  }
 }

 if(dealOfDay!==undefined){
  const on=dealOfDay===true||dealOfDay==="true";
  if(on){
   if(!product.isActive) return bad("Show this product before promoting it");
   const already=product.dealDay===today;
   if(!already||product.dealRank<rank){
    if(!already){
     const used=await Product.countDocuments({...mine,dealRank:rank,dealDay:today,isDeleted:{$ne:true},_id:{$ne:product._id}});
     if(used>=LIMITS.dealOfDay[who]) return bad(`You can have up to ${LIMITS.dealOfDay[who]} deals of the day`);
    }
    product.dealDay=today; product.dealRank=rank;
   }
  }else{
   if(product.dealDay===today&&product.dealRank>rank) return res.status(403).json({message:"This deal of the day was set by the admin"});
   product.dealDay=""; product.dealRank=0;
  }
 }

 if(flash!==undefined){
  if(flash===null||flash===false){ product.flashPrice=0; product.flashStart=null; product.flashEnd=null; }
  else{
   if(typeof flash!=="object") return bad("Enter a valid flash sale price");
   const fp=Number(flash.price);
   if(flash.price===undefined||flash.price===""||!Number.isFinite(fp)||fp<=0) return bad("Enter a valid flash sale price");
   if(fp>=product.price) return bad("Flash price must be lower than the selling price");
   let start=now;
   if(flash.startAt){ start=new Date(flash.startAt); if(isNaN(start)) return bad("Enter a valid start or end time"); if(start<now) start=now; }
   let end;
   if(flash.endAt) end=new Date(flash.endAt);
   else if(flash.hours!==undefined&&flash.hours!=="") end=new Date(start.getTime()+Number(flash.hours)*3600e3);
   else return bad("Enter a valid start or end time");
   if(isNaN(end)) return bad("Enter a valid start or end time");
   if(start.getTime()-now.getTime()>MAX_SCHEDULE_DAYS*864e5) return bad(`A flash sale cannot start more than ${MAX_SCHEDULE_DAYS} days from now`);
   const mins=(end-start)/60000;
   if(mins<MIN_FLASH_MINUTES) return bad(`A flash sale must run for at least ${MIN_FLASH_MINUTES} minutes`);
   if(mins>MAX_FLASH_HOURS*60) return bad("A flash sale can run for at most 7 days");
   product.flashPrice=fp; product.flashStart=start; product.flashEnd=end;
  }
 }
 await product.save();
 res.json({product:withDeal(product,now,{raw:true})});
});

router.delete("/:id",protect,allowRoles("vendor","admin"),async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({message:"Product not found"});
 const product=await Product.findById(req.params.id);
 if(!product) return res.status(404).json({message:"Product not found"});
 if(req.user.role==="vendor" && String(product.vendor)!==String(req.user._id)) return res.status(403).json({message:"Not your product"});
 product.isActive=false; product.isDeleted=true; await product.save(); res.json({message:"Product removed"});
});
export default router;

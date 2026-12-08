import React, { useEffect, useState } from "react";
import { Plus, Package, ClipboardList, Image as ImageIcon, Eye, EyeOff, Pencil, Trash2, Tags, Zap, LayoutDashboard, Store, Upload, Ticket, Settings, FileCheck2, LogOut, RotateCcw, MessageCircle, Layers, Calculator, AlertTriangle, Percent } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import OrderList from "./OrderList";
import { PrepStats } from "./PrepTimer";
import ProductCatalog from "./ProductCatalog";
import VendorDashboard from "./VendorDashboard";
import BulkUpload from "./BulkUpload";
import ShopProfile from "./ShopProfile";
import CouponManager from "./CouponManager";
import PromoModal, { PromoTags } from "./PromoModal";
import PickupRequests from "./PickupRequests";
import ShopDocuments from "./ShopDocuments";
import DashShell from "./DashShell";
import ReturnsPanel from "./ReturnsPanel";
import IssuesPanel from "./IssuesPanel";
import BatchManager from "./BatchManager";
import ChatPanel from "./ChatPanel";
import useChatUnread from "../useChatUnread";
import DataTable, { Badge } from "./DataTable";
import FreshnessTag from "./Freshness";
import VendorCommission from "./VendorCommission";
import ProfitReport, { ProfitPreview, ProfitBadge } from "./ProfitCalculator";
import { pname, pnameAlt } from "../productName";

const DEFAULT_CATS = ["Groceries", "Fruits", "Vegetables", "Dairy", "Bakery", "Snacks", "Beverages", "Household", "Clothing & Fashion"];
const emptyProduct = { name: "", nameEn: "", nameMr: "", nameHi: "", description: "", category: "Groceries", subcategory: "", price: "", mrp: "", costPrice: "", stock: "", image: null, unit: "", soldByWeight: false, weightStep: "0.25", expiryDate: "", batchTracked: false, variants: [] };
const LOW_STOCK = 5;

export default function VendorArea({ user, onLogout, orders, reloadOrders, setMsg, apiError, imageUrl, onStatus, onAvailability }) {
  const { t, tr, lang } = useLang();
  const [tab, setTab] = useState("dashboard");
  const [mine, setMine] = useState([]);
  const [chatUnread, setChatUnread] = useChatUnread(tab);
  const [shopDocs, setShopDocs] = useState(null); // verification state of the shop documents (null until loaded)
  useEffect(() => { api.get("/shop-docs").then(r => setShopDocs(r.data)).catch(() => {}); }, []);
  // Returns waiting for this shop: new requests to decide and returned items to confirm (badge on the Returns menu item)
  const [retTodo, setRetTodo] = useState(0);
  const loadRetTodo = () => api.get("/returns/mine").then(r => setRetTodo(r.data.returns.filter(x => ["requested", "handed_over"].includes(x.status)).length)).catch(() => {});
  useEffect(() => { loadRetTodo(); }, [orders, tab]);
  const [issueTodo, setIssueTodo] = useState(0);
  const loadIssueTodo = () => api.get("/issues/mine").then(r => setIssueTodo(r.data.issues.filter(x => x.can.respond).length)).catch(() => {});
  useEffect(() => { loadIssueTodo(); }, [orders, tab]);
  const [form, setForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);
  const [stockDraft, setStockDraft] = useState({});
  const [promoFor, setPromoFor] = useState(null);   // product whose Promote window (feature / deal of the day / flash sale) is open
  const [sizeFor, setSizeFor] = useState(null);     // product id whose "add size" row is open
  const [sizeDraft, setSizeDraft] = useState({ unit: "", price: "", stock: "" });
  const [fileKey, setFileKey] = useState(0);
  const [cats, setCats] = useState({ defaults: DEFAULT_CATS, subcategories: {}, shared: [], custom: [] });
  const [newCat, setNewCat] = useState("");
  const [newCatImage, setNewCatImage] = useState(null);
  const [catFileKey, setCatFileKey] = useState(0);
  const catLabel = c => (t("cat_" + c) !== "cat_" + c ? t("cat_" + c) : c);
  const subLabel = s => (t("sub_" + s) !== "sub_" + s ? t("sub_" + s) : s);

  async function loadMine() {
    try { const r = await api.get("/products/mine"); setMine(r.data.products); } catch (e) { setMsg(apiError(e)); }
  }
  async function loadCats() {
    try { const r = await api.get("/categories/mine"); setCats(r.data); } catch (e) { setMsg(apiError(e)); }
  }
  useEffect(() => { loadMine(); loadCats(); }, []);

  async function addCategory(e) {
    e.preventDefault();
    if (!newCat.trim()) return;
    const data = new FormData();
    data.append("name", newCat);
    if (newCatImage) data.append("image", newCatImage);
    try {
      await api.post("/categories", data, { headers: { "Content-Type": "multipart/form-data" } });
      setNewCat(""); setNewCatImage(null); setCatFileKey(k => k + 1); setMsg(t("categoryAdded")); await loadCats();
    } catch (err) { setMsg(apiError(err)); }
  }
  async function changeCategoryImage(c, file) {
    if (!file) return;
    const data = new FormData(); data.append("image", file);
    try { await api.patch(`/categories/${c._id}`, data, { headers: { "Content-Type": "multipart/form-data" } }); setMsg(t("categoryImageSaved")); await loadCats(); } catch (err) { setMsg(apiError(err)); }
  }
  async function removeCategoryImage(c) {
    try { await api.patch(`/categories/${c._id}`, { removeImage: true }); setMsg(t("categoryImageSaved")); await loadCats(); } catch (err) { setMsg(apiError(err)); }
  }
  async function removeCategory(c) {
    if (!window.confirm(t("confirmDeleteCategory"))) return;
    try { await api.delete(`/categories/${c._id}`); setMsg(t("categoryRemoved")); await loadCats(); } catch (err) { setMsg(apiError(err)); }
  }

  // Product name in English / Marathi / Hindi: filled in automatically while the vendor types the name.
  // A language the vendor has edited by hand is never overwritten.
  const [nameTouched, setNameTouched] = useState({});
  const [origName, setOrigName] = useState("");
  useEffect(() => {
    const name = form.name.trim();
    if (tab !== "form" || !name || (editingId && name === origName.trim())) return;
    let stop = false;
    const timer = setTimeout(() => {
      api.get("/products/translate-name", { params: { name } }).then(r => {
        if (stop) return;
        const n = r.data.names || {};
        setForm(f => ({ ...f, nameEn: nameTouched.en ? f.nameEn : n.en || "", nameMr: nameTouched.mr ? f.nameMr : n.mr || "", nameHi: nameTouched.hi ? f.nameHi : n.hi || "" }));
      }).catch(() => {});
    }, 450);
    return () => { stop = true; clearTimeout(timer); };
  }, [form.name, tab]);
  const setLangName = (key, l, v) => { setNameTouched(x => ({ ...x, [l]: true })); setForm(f => ({ ...f, [key]: v })); };

  const requests = orders.filter(o => o.status === "placed" && o.items?.some(i => i.availability === "pending"));
  const others = orders.filter(o => !requests.includes(o));

  function startEdit(p) {
    setEditingId(p._id); setNameTouched({}); setOrigName(p.name);
    setForm({ name: p.name, nameEn: p.nameI18n?.en || "", nameMr: p.nameI18n?.mr || "", nameHi: p.nameI18n?.hi || "", description: p.description || "", category: p.category, subcategory: p.subcategory || "", price: String(p.price), mrp: p.mrp > 0 ? String(p.mrp) : "", costPrice: p.costPrice !== null && p.costPrice !== undefined ? String(p.costPrice) : "", stock: String(p.stock), image: null, unit: p.unit || "", soldByWeight: !!p.soldByWeight, weightStep: String(p.weightStep || 0.25), expiryDate: p.expiryDate || "", batchTracked: !!p.batchTracked, variants: [] });
    setFileKey(k => k + 1); setTab("form");
  }
  function resetForm() { setEditingId(null); setNameTouched({}); setOrigName(""); setForm(emptyProduct); setFileKey(k => k + 1); }

  async function saveProduct(e) {
    e.preventDefault();
    const data = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (k !== "variants" && v !== null && (v !== "" || editingId)) data.append(k, v); });
    const extra = form.variants.filter(v => v.unit.trim() || v.price !== "");
    if (!editingId && !form.soldByWeight && extra.length) data.append("variants", JSON.stringify(extra));
    try {
      if (editingId) { await api.patch(`/products/${editingId}`, data, { headers: { "Content-Type": "multipart/form-data" } }); setMsg(t("productUpdated")); }
      else { await api.post("/products", data, { headers: { "Content-Type": "multipart/form-data" } }); setMsg(t("productAdded")); }
      resetForm(); await loadMine(); setTab("products");
    } catch (e) { setMsg(apiError(e)); }
  }

  async function patchProduct(id, body, okMsg) {
    try { await api.patch(`/products/${id}`, body); if (okMsg) setMsg(okMsg); await loadMine(); } catch (e) { setMsg(apiError(e)); }
  }
  async function addSize(p) {
    try {
      await api.post(`/products/${p._id}/variant`, sizeDraft);
      setMsg(t("sizeAdded")); setSizeFor(null); setSizeDraft({ unit: "", price: "", stock: "" }); await loadMine();
    } catch (e) { setMsg(apiError(e)); }
  }
  async function removeProduct(p) {
    if (!window.confirm(t("confirmDelete"))) return;
    try { await api.delete(`/products/${p._id}`); setMsg(t("productRemoved")); await loadMine(); } catch (e) { setMsg(apiError(e)); }
  }
  async function respond(id, response) { await onAvailability(id, response); }
  // Preparation timer: usual prep time (suggested when starting) and the step buttons on each order
  const [prepDefault, setPrepDefault] = useState(15);
  useEffect(() => { api.get("/vendor/shop").then(r => setPrepDefault(r.data.shop.prepMinutes || 15)).catch(() => {}); }, []);
  async function prepStep(id, body) {
    try { const r = await api.post(`/orders/${id}/prep`, body); setMsg(tr(r.data.message)); }
    catch (e) { setMsg(apiError(e)); }
    finally { reloadOrders?.(); }
  }

  const groups = [
    { id: "main", label: t("shGrpMain"), items: [
      { id: "dashboard", label: t("vTabDashboard"), icon: LayoutDashboard },
      { id: "orders", label: t("tabVendorOrders"), icon: ClipboardList, badge: requests.length || null },
      { id: "returns", label: t("rtTab"), icon: RotateCcw, badge: retTodo || null },
      { id: "issues", label: t("isTab"), icon: AlertTriangle, badge: issueTodo || null },
      { id: "chat", label: t("chatNav"), icon: MessageCircle, badge: chatUnread || null }] },
    { id: "catalog", label: t("shGrpCatalog"), items: [
      { id: "products", label: t("tabProducts"), icon: Package },
      { id: "form", label: editingId ? t("editProduct") : t("tabAddProduct"), icon: Plus },
      { id: "batches", label: t("btTab"), icon: Layers },
      { id: "bulk", label: t("vTabBulk"), icon: Upload },
      { id: "categories", label: t("tabCategories"), icon: Tags },
      { id: "marketplace", label: t("tabMarketplace"), icon: Store }] },
    { id: "sales", label: t("shGrpSales"), items: [{ id: "profit", label: t("pmTab"), icon: Calculator }, { id: "commission", label: t("vcTab"), icon: Percent }, { id: "coupons", label: t("vTabCoupons"), icon: Ticket }] },
    { id: "shop", label: t("shGrpShop"), items: [
      { id: "shop", label: t("vTabShopProfile"), icon: Settings },
      { id: "shopdocs", label: t("sdNav"), icon: FileCheck2, badge: shopDocs && shopDocs.verification.status !== "approved" ? "!" : null }] }
  ];

  return (
    <DashShell title={t("shVendorPanel")} icon={Store} groups={groups} active={tab} onSelect={setTab} theme="vx" searchable bottomIds={["dashboard", "orders", "products", "shopdocs"]}
      footer={onLogout && <button type="button" onClick={onLogout}><LogOut size={16} /> {t("vxLogout")}</button>}>
      <PickupRequests orders={orders} reloadOrders={reloadOrders} setMsg={setMsg} apiError={apiError} />
      {tab === "shopdocs" && <ShopDocuments data={shopDocs} setData={setShopDocs} setMsg={setMsg} apiError={apiError} />}
      {tab === "dashboard" && <VendorDashboard user={user} orders={orders} products={mine} docs={shopDocs?.verification} goDocs={() => setTab("shopdocs")} imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} goOrders={() => setTab("orders")} onStockChanged={loadMine} />}
      {tab === "commission" && <VendorCommission setMsg={setMsg} apiError={apiError} />}
      {tab === "profit" && <ProfitReport setMsg={setMsg} apiError={apiError} onEdit={id => { const p = mine.find(x => x._id === id); if (p) startEdit(p); }} />}
      {tab === "coupons" && <CouponManager setMsg={setMsg} apiError={apiError} imageUrl={imageUrl} />}
      {tab === "bulk" && <BulkUpload setMsg={setMsg} apiError={apiError} onImported={() => { loadMine(); loadCats(); }} />}
      {tab === "shop" && <ShopProfile imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />}

      {tab === "batches" && <BatchManager role="vendor" products={mine} setMsg={setMsg} apiError={apiError} onChanged={loadMine} />}
      {tab === "returns" && <ReturnsPanel role="vendor" setMsg={setMsg} apiError={apiError} onChanged={loadRetTodo} />}
      {tab === "issues" && <IssuesPanel role="vendor" setMsg={setMsg} apiError={apiError} onChanged={loadIssueTodo} />}
      {tab === "chat" && <ChatPanel role="vendor" onUnreadChange={setChatUnread} setMsg={setMsg} apiError={apiError} />}
      {tab === "orders" && (
        <>
          <PrepStats refreshKey={orders.map(o => o._id + o.status + (o.myStage || "")).join("|")} />
          <section className="panel">
            <h2><ClipboardList /> {t("availRequests")}</h2>
            <p className="muted">{t("availRequestsHint")}</p>
            {requests.length === 0 ? <p className="muted">{t("noRequests")}</p> : <OrderList orders={requests} vendor onAvailability={respond} onStatus={onStatus} onPrep={prepStep} prepDefault={prepDefault} />}
          </section>
          <section className="panel">
            <h2>{t("otherOrders")}</h2>
            <OrderList orders={others} vendor onAvailability={respond} onStatus={onStatus} onPrep={prepStep} prepDefault={prepDefault} />
          </section>
        </>
      )}

      {tab === "products" && (
        <section className="panel">
          <h2><Package /> {t("myProducts")}</h2>
          <DataTable rows={mine} empty={t("noVendorProducts")} rowClass={p => (p.isActive ? "" : "dim")}
            searchText={p => [p.name, p.nameI18n?.en, p.nameI18n?.mr, p.nameI18n?.hi, p.category, p.subcategory, p.unit].join(" ")} historyScope="products" searchPlaceholder={t("shSearchProducts")}
            filters={[
              { key: "cat", label: t("shColCategory"), get: p => p.category, options: [...new Set(mine.map(p => p.category))].map(c => [c, catLabel(c)]) },
              { key: "exp", label: t("expCol"), sort: p => p.expiryDate || "9999", render: p => p.expiryDate ? <div><FreshnessTag f={p.freshness} full />{p.freshness?.state === "expired" && <Badge tone="bad">{t("expHiddenNote")}</Badge>}</div> : <small className="muted">{t("expNoDate")}</small> },
              { key: "vis", label: t("shColVisibility"), get: p => !!p.isActive, options: [["true", t("visible")], ["false", t("hidden")]] },
              { key: "stock", label: t("shColStock"), get: p => (p.stock <= 0 ? "out" : p.stock <= LOW_STOCK ? "low" : "ok"), options: [["low", t("lowStock")], ["out", t("outOfStock")]] }
            ]}
            toolbar={<button type="button" className="primary small" onClick={() => { resetForm(); setTab("form"); }}><Plus size={14} /> {t("tabAddProduct")}</button>}
            columns={[
              { key: "name", label: t("shColProduct"), render: p => (
                <div>
                  <div className="cellMain">{p.image ? <img src={imageUrl(p.image)} alt="" /> : <div className="thumb"><Package size={16} /></div>}<div><b>{pname(p, lang)}{p.unit && <span className="unitTag"> · {p.unit}</span>}</b>{pnameAlt(p, lang) && <small>{pnameAlt(p, lang)}</small>}<small>{catLabel(p.category)}{p.subcategory ? ` › ${subLabel(p.subcategory)}` : ""}</small></div></div>
                  {sizeFor === p._id && (
                    <div className="sizeRow">
                      <input placeholder={t("sizeUnitPh")} aria-label={t("unit")} maxLength={20} value={sizeDraft.unit} onChange={e => setSizeDraft({ ...sizeDraft, unit: e.target.value })} />
                      <input type="number" min="0" step="0.01" placeholder={t("sellingPrice")} aria-label={t("sellingPrice")} value={sizeDraft.price} onChange={e => setSizeDraft({ ...sizeDraft, price: e.target.value })} />
                      <input type="number" min="0" step="0.01" placeholder={t("pmCost")} aria-label={t("pmCost")} value={sizeDraft.costPrice ?? ""} onChange={e => setSizeDraft({ ...sizeDraft, costPrice: e.target.value })} />
                      <input type="number" min="0" placeholder={t("stock")} aria-label={t("stock")} value={sizeDraft.stock} onChange={e => setSizeDraft({ ...sizeDraft, stock: e.target.value })} />
                      <button type="button" className="primary small" disabled={!sizeDraft.unit.trim() || sizeDraft.price === ""} onClick={() => addSize(p)}>{t("addSize")}</button>
                    </div>
                  )}
                </div>) },
              { key: "price", label: t("shColPrice"), sort: p => Number(p.price) || 0, render: p => <>₹{p.price}{p.soldByWeight ? ` / ${p.unit}` : ""}{p.mrp > p.price && <s className="mrp">₹{p.mrp}</s>}</> },
              { key: "profit", label: t("pmProfitCol"), sort: p => p.profit?.marginPct ?? -1e9, render: p => (p.profit?.hasCost ? (
                <div className="profitCell">
                  <small>{t("pmCost")}: ₹{p.profit.cost}</small>
                  <small className={p.profit.profit < 0 ? "pmNeg" : ""}>{t("pmProfitUnit")}: ₹{p.profit.profit}</small>
                  <ProfitBadge status={p.profit.status}>{p.profit.marginPct !== null ? `${p.profit.marginPct}% ${t("pmMargin")}` : undefined}</ProfitBadge>
                  {p.profit.flashBelowCost && <small className="pmNeg">{t("pmFlashLow")}</small>}
                </div>) : <small className="muted">{t("pmNoCost")}</small>) },
              { key: "stock", label: t("shColStock"), sort: p => Number(p.stock) || 0, render: p => {
                const draft = stockDraft[p._id] ?? String(p.stock);
                return (
                  <div>
                    <div className="stockEdit">
                      <input type="number" min="0" step={p.soldByWeight ? 0.25 : 1} aria-label={t("stock")} value={draft} onChange={e => setStockDraft(d => ({ ...d, [p._id]: e.target.value }))} />
                      <button className="outline small" disabled={draft === "" || Number(draft) === p.stock} onClick={async () => { await patchProduct(p._id, { stock: Number(draft) }, t("stockUpdated")); setStockDraft(d => { const n = { ...d }; delete n[p._id]; return n; }); }}>{t("updateStock")}</button>
                    </div>
                    {p.stock <= 0 ? <Badge tone="bad">{t("outOfStock")}</Badge> : p.stock <= LOW_STOCK && <Badge tone="warn">{t("lowStock")}</Badge>}
                  </div>); } },
              { key: "vis", label: t("shColVisibility"), sort: p => (p.isActive ? 1 : 0), render: p => <Badge tone={p.isActive ? "ok" : "bad"}>{p.isActive ? t("visible") : t("hidden")}</Badge> },
              { key: "promo", label: t("shColPromo"), sort: false, render: p => <PromoTags p={p} /> },
              { key: "act", label: t("shColActions"), sort: false, render: p => (
                <div className="rowBtns">
                  <button className="outline small" onClick={() => patchProduct(p._id, { isActive: !p.isActive })}>{p.isActive ? <><EyeOff size={14} /> {t("hide")}</> : <><Eye size={14} /> {t("show")}</>}</button>
                  <button className="outline small" onClick={() => setPromoFor(p)}><Zap size={14} /> {t("promoBtn")}</button>
                  {!p.soldByWeight && <button className="outline small" onClick={() => { setSizeFor(sizeFor === p._id ? null : p._id); setSizeDraft({ unit: "", price: "", stock: "" }); }}><Plus size={14} /> {t("addSize")}</button>}
                  <button className="outline small" onClick={() => startEdit(p)}><Pencil size={14} /> {t("edit")}</button>
                  <button className="outline small danger" aria-label={t("del")} onClick={() => removeProduct(p)}><Trash2 size={14} /></button>
                </div>) }
            ]} />
          {promoFor && <PromoModal product={promoFor} onClose={() => setPromoFor(null)} onSaved={loadMine} setMsg={setMsg} apiError={apiError} />}
        </section>
      )}

      {tab === "marketplace" && <ProductCatalog imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />}

      {tab === "categories" && (
        <section className="panel">
          <h2><Tags /> {t("categoriesTitle")}</h2>
          <p className="muted">{t("categoriesHint")}</p>
          <form className="catAdd" onSubmit={addCategory}>
            <input value={newCat} maxLength={40} onChange={e => setNewCat(e.target.value)} placeholder={t("newCategoryPh")} aria-label={t("addCategory")} />
            <label className="upload catUpload"><ImageIcon size={16} /> {newCatImage ? newCatImage.name : t("categoryImageOptional")}
              <input key={catFileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setNewCatImage(e.target.files[0] || null)} />
            </label>
            <button className="primary" disabled={!newCat.trim()}><Plus size={16} /> {t("addCategory")}</button>
          </form>
          <b>{t("yourCategories")}</b>
          {cats.custom.length === 0 ? <p className="muted">{t("noCustomCategories")}</p> : (
            <div className="catCards">
              {cats.custom.map(c => (
                <div className={`catCard ${c.status}`} key={c._id}>
                  <div className="catThumb">{c.image ? <img src={imageUrl(c.image)} alt="" /> : <span>🏷️</span>}</div>
                  <div className="catMeta">
                    <b>{c.name}</b>
                    <span className={`statusPill ${c.status}`}>{t("catStatus_" + c.status)}</span>
                    {c.status === "rejected" && c.reviewNote && <small className="reason">{t("catReason", { note: c.reviewNote })}</small>}
                    <small>{t("productsCount", { n: c.products })}</small>
                    <div className="catBtns">
                      <label className="outline small fileBtn"><ImageIcon size={13} /> {c.image ? t("changeImage") : t("addImage")}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { changeCategoryImage(c, e.target.files[0]); e.target.value = ""; }} />
                      </label>
                      {c.image && <button type="button" className="outline small" onClick={() => removeCategoryImage(c)}>{t("removeImage")}</button>}
                      {c.products === 0 && <button type="button" className="outline small danger" aria-label={t("del")} onClick={() => removeCategory(c)}><Trash2 size={13} /></button>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <b>{t("builtInCategories")}</b>
          <div className="catChips">{cats.defaults.map(c => <span className="catChip" key={c}>{catLabel(c)}</span>)}</div>
          {cats.shared.length > 0 && (
            <>
              <b>{t("sharedCategories")}</b>
              <p className="muted sharedNote">{t("sharedCategoriesHint")}</p>
              <div className="catChips">{cats.shared.map(c => <span className="catChip custom" key={c}>{c}</span>)}</div>
            </>
          )}
        </section>
      )}

      {tab === "form" && (
        <section className="panel formPanel">
          <h2><Plus /> {editingId ? t("editProduct") : t("addProduct")}</h2>
          <form onSubmit={saveProduct}>
            <label>{t("productName")}<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <fieldset className="langNames">
              <legend>{t("nameInLanguages")}</legend>
              <small className="muted">{t("nameInLanguagesHint")}</small>
              <div className="langNameGrid">
                <label>English<input value={form.nameEn} maxLength={120} onChange={e => setLangName("nameEn", "en", e.target.value)} /></label>
                <label>मराठी<input value={form.nameMr} maxLength={120} onChange={e => setLangName("nameMr", "mr", e.target.value)} /></label>
                <label>हिन्दी<input value={form.nameHi} maxLength={120} onChange={e => setLangName("nameHi", "hi", e.target.value)} /></label>
              </div>
              {(form.nameEn || form.nameMr || form.nameHi) && <small className="namePreview">{t("nameShownAs")}: <b>{[form.nameEn, form.nameMr, form.nameHi].filter(Boolean).join(" - ")}</b></small>}
            </fieldset>
            <label>{t("description")}<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <label>{t("category")}
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value, subcategory: "" })}>
                {[...new Set([...cats.defaults, ...cats.shared])].map(x => <option key={x} value={x}>{catLabel(x)}</option>)}
              </select>
            </label>
            {(cats.subcategories?.[form.category] || []).length > 0 && (
              <label>{t("subCategory")} <small className="muted">({t("subCategoryHint")})</small>
                <select value={form.subcategory} onChange={e => setForm({ ...form, subcategory: e.target.value })}>
                  <option value="">{t("subNone")}</option>
                  {cats.subcategories[form.category].map(x => <option key={x} value={x}>{subLabel(x)}</option>)}
                </select>
              </label>
            )}
            <label className="check"><input type="checkbox" checked={form.soldByWeight} disabled={!!editingId && mine.find(x => x._id === editingId)?.groupId} onChange={e => setForm({ ...form, soldByWeight: e.target.checked, unit: e.target.checked ? (form.unit || "kg") : form.unit, variants: e.target.checked ? [] : form.variants })} /> {t("soldByWeight")}</label>
            <div className="twoFields">
              <label>{form.soldByWeight ? t("weightUnit") : t("unit")}<input value={form.unit} maxLength={20} placeholder={form.soldByWeight ? "kg" : t("unitPh")} onChange={e => setForm({ ...form, unit: e.target.value })} /></label>
              {form.soldByWeight && <label>{t("weightStep")}
                <select value={form.weightStep} onChange={e => setForm({ ...form, weightStep: e.target.value })}>{["0.25", "0.5", "1"].map(x => <option key={x} value={x}>{x} {form.unit || "kg"}</option>)}</select>
              </label>}
            </div>
            {form.soldByWeight && <small className="muted">{t("weightHint")}</small>}
            <div className="twoFields">
              <label>{form.soldByWeight ? t("pricePerUnit", { unit: form.unit || "kg" }) : t("sellingPrice")}<input required type="number" min="0" step="0.01" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></label>
              <label>{t("oldPrice")}<input type="number" min="0" step="0.01" value={form.mrp} onChange={e => setForm({ ...form, mrp: e.target.value })} /></label>
            </div>
            <small className="muted">{t("oldPriceHint")}</small>
            {Number(form.mrp) > Number(form.price) && Number(form.price) > 0 && <small className="priceRow"><span className="pricePill">₹{form.price}</span><s className="mrp big">₹{form.mrp}</s><span className="offInline">{t("offPercent", { n: Math.round((1 - Number(form.price) / Number(form.mrp)) * 100) })}</span></small>}
            <label>{t("pmCost")} <small className="muted">({t("pmPrivate")})</small><input type="number" min="0" step="0.01" value={form.costPrice} onChange={e => setForm({ ...form, costPrice: e.target.value })} /></label>
            <ProfitPreview price={form.price} cost={form.costPrice} onUsePrice={p => setForm(f => ({ ...f, price: String(p) }))} />
            <label>{t("stock")}{form.soldByWeight ? ` (${form.unit || "kg"})` : ""}<input type="number" min="0" step={form.soldByWeight ? 0.25 : 1} value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></label>
            <label>{t("expiryDate")}<input type="date" disabled={form.batchTracked} title={form.batchTracked ? t("btManaged") : undefined} value={form.expiryDate} min={editingId ? undefined : new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)} onChange={e => setForm({ ...form, expiryDate: e.target.value })} /></label>
            <small className="muted">{t("expiryHint", { n: 3 })}</small>
            {!editingId && !form.soldByWeight && (
              <div className="variantsBox">
                <b>{t("moreSizes")}</b><small className="muted">{t("moreSizesHint")}</small>
                {form.variants.map((v, i) => (
                  <div className="sizeRow" key={i}>
                    <input placeholder={t("sizeUnitPh")} aria-label={t("unit")} maxLength={20} value={v.unit} onChange={e => setForm({ ...form, variants: form.variants.map((x, j) => j === i ? { ...x, unit: e.target.value } : x) })} />
                    <input type="number" min="0" step="0.01" placeholder={t("sellingPrice")} aria-label={t("sellingPrice")} value={v.price} onChange={e => setForm({ ...form, variants: form.variants.map((x, j) => j === i ? { ...x, price: e.target.value } : x) })} />
                    <input type="number" min="0" step="0.01" placeholder={t("pmCost")} aria-label={t("pmCost")} value={v.costPrice ?? ""} onChange={e => setForm({ ...form, variants: form.variants.map((x, j) => j === i ? { ...x, costPrice: e.target.value } : x) })} />
                    <input type="number" min="0" placeholder={t("stock")} aria-label={t("stock")} value={v.stock} onChange={e => setForm({ ...form, variants: form.variants.map((x, j) => j === i ? { ...x, stock: e.target.value } : x) })} />
                    <button type="button" className="iconBtn" aria-label={t("remove")} onClick={() => setForm({ ...form, variants: form.variants.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
                  </div>
                ))}
                {form.variants.length < 10 && <button type="button" className="outline small" onClick={() => setForm({ ...form, variants: [...form.variants, { unit: "", price: "", stock: "" }] })}><Plus size={14} /> {t("addSize")}</button>}
              </div>
            )}
            <label className="upload"><ImageIcon /> {editingId ? t("newImageOptional") : t("productImage")}
              <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setForm({ ...form, image: e.target.files[0] })} />
            </label>
            <button className="primary full">{editingId ? t("saveChanges") : t("publish")}</button>
            {editingId && <button type="button" className="outline full" onClick={() => { resetForm(); setTab("products"); }}>{t("cancelEdit")}</button>}
          </form>
        </section>
      )}
    </DashShell>
  );
}

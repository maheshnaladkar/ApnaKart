import React, { useEffect, useState } from "react";
import { Package, Store, Search, Zap } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import PromoModal, { PromoTags } from "./PromoModal";
import { pname, pnameAlt } from "../productName";
import DataTable, { Badge } from "./DataTable";
import HistoryInput from "./HistoryInput";

// Read-only product list shared by Admin (all products, all shops) and Vendors (other shops' products).
// Every row shows the vendor's store name.
export default function ProductCatalog({ admin, imageUrl, setMsg, apiError }) {
  const { t, lang } = useLang();
  const [products, setProducts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [cats, setCats] = useState([]);
  const [filters, setFilters] = useState({ q: "", category: "all", vendor: "all" });
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState("");
  const [promoFor, setPromoFor] = useState(null); // admin: product whose Promote window is open
  const [reload, setReload] = useState(0);
  const catLabel = c => (t("cat_" + c) !== "cat_" + c ? t("cat_" + c) : c);

  useEffect(() => {
    api.get("/categories").then(r => setCats([...r.data.defaults, ...r.data.custom])).catch(() => {});
    if (!admin) return;
    api.get("/admin/vendors").then(r => setVendors(r.data.vendors)).catch(() => {});
  }, [admin]);

  useEffect(() => {
    const id = setTimeout(async () => {
      const params = {};
      if (filters.q.trim()) params.q = filters.q.trim();
      if (filters.category !== "all") params.category = filters.category;
      if (admin && filters.vendor !== "all") params.vendor = filters.vendor;
      try { const r = await api.get("/products/catalog", { params }); setProducts(r.data.products); setLoaded(true); setErr(""); }
      catch (e) { const m = apiError(e); setErr(m); setLoaded(true); setMsg(m); console.error("Product catalog failed:", e); }
    }, 300);
    return () => clearTimeout(id);
  }, [filters, reload]);

  // Category choices: the built-in ones plus any custom category that appears in the list
  const catOptions = [...new Set([...cats, ...products.map(p => p.category)])];
  const shopOf = p => p.vendor?.shopName || p.vendor?.name || t("unnamedShop");

  return (
    <section className="panel">
      <h2><Store /> {admin ? t("adminProductsTitle") : t("marketplaceTitle")}</h2>
      <p className="muted">{admin ? t("adminProductsHint") : t("marketplaceHint")}</p>
      <div className="filterBar">
        <div className="searchBox sgWrap"><Search size={16} /><HistoryInput scope="catalog" value={filters.q} onChange={v => setFilters(f => ({ ...f, q: v }))} placeholder={t("searchCatalogPh")} /></div>
        <select aria-label={t("category")} value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}>
          <option value="all">{t("allCategories")}</option>
          {catOptions.map(c => <option key={c} value={c}>{catLabel(c)}</option>)}
        </select>
        {admin && (
          <select aria-label={t("shop")} value={filters.vendor} onChange={e => setFilters({ ...filters, vendor: e.target.value })}>
            <option value="all">{t("allShops")}</option>
            {vendors.map(v => <option key={v._id} value={v._id}>{v.shopName || v.name}</option>)}
          </select>
        )}
      </div>
      <DataTable rows={products} error={err} loading={!loaded} empty={t("noCatalog")} rowClass={p => (p.isActive ? "" : "dim")}
        columns={[
          { key: "name", label: t("shColProduct"), render: p => <div className="cellMain">{p.image ? <img src={imageUrl(p.image)} alt="" /> : <div className="thumb"><Package size={16} /></div>}<div><b>{pname(p, lang)}{p.unit && <span className="unitTag"> · {p.unit}</span>}</b>{pnameAlt(p, lang) && <small>{pnameAlt(p, lang)}</small>}<small>{catLabel(p.category)}</small></div></div> },
          { key: "shop", label: t("shColShop"), sort: shopOf, render: p => <span className="shopTag"><Store size={12} /> {shopOf(p)}</span> },
          { key: "price", label: t("shColPrice"), sort: p => Number(p.price) || 0, render: p => <>₹{p.price}{p.soldByWeight ? ` / ${p.unit}` : ""}{p.mrp > p.price && <s className="mrp">₹{p.mrp}</s>}</> },
          { key: "stock", label: t("shColStock"), sort: p => Number(p.stock) || 0, render: p => (p.stock <= 0 ? <Badge tone="bad">{t("outOfStock")}</Badge> : p.stock) },
          { key: "vis", label: t("shColVisibility"), sort: p => (p.isActive ? 1 : 0), render: p => <Badge tone={p.isActive ? "ok" : "bad"}>{p.isActive ? t("visible") : t("hidden")}</Badge> },
          { key: "promo", label: t("shColPromo"), sort: false, render: p => <PromoTags p={p} /> },
          ...(admin ? [{ key: "act", label: t("shColActions"), sort: false, render: p => <button className="outline small" onClick={() => setPromoFor(p)}><Zap size={14} /> {t("promoBtn")}</button> }] : [])
        ]} />
      {promoFor && <PromoModal admin product={promoFor} onClose={() => setPromoFor(null)} onSaved={() => setReload(n => n + 1)} setMsg={setMsg} apiError={apiError} />}
    </section>
  );
}

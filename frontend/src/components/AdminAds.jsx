import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, Pencil, Trash2, Pause, Play, Eye, Plus, X } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const EMPTY = { kind: "shop", vendor: "", product: "", title: "", subtitle: "", badge: "Trending", startsAt: "", endsAt: "", sortOrder: "0", isActive: true };
const BADGES = ["Trending", "New", "Hot deal", "Fresh", "Sale"];
const toLocal = d => { if (!d) return ""; const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const toIso = v => (v ? new Date(v).toISOString() : "");

// Admin: flash trending shops and their products at the top of the customer shop.
export default function AdminAds({ imageUrl, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [ads, setAds] = useState([]);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null); // ad being edited
  const [file, setFile] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [preview, setPreview] = useState("");
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = () => api.get("/ads/admin/all").then(r => setAds(r.data.ads)).catch(e => setMsg(apiError(e)));
  useEffect(() => {
    load();
    api.get("/admin/vendors").then(r => setShops(r.data.vendors.filter(v => v.isApproved))).catch(() => {});
  }, []);
  useEffect(() => {
    if (form.kind !== "product" || !form.vendor) { setProducts([]); return; }
    api.get("/products/catalog", { params: { vendor: form.vendor } }).then(r => setProducts(r.data.products.filter(p => p.isActive !== false))).catch(() => setProducts([]));
  }, [form.kind, form.vendor]);
  useEffect(() => {
    if (!file) { setPreview(""); return undefined; }
    const u = URL.createObjectURL(file); setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const set = patch => setForm(f => ({ ...f, ...patch }));
  const shopName = s => s.shopName || s.name;
  function reset() { setForm(EMPTY); setEditing(null); setFile(null); setRemoveImage(false); setFileKey(k => k + 1); }
  function edit(a) {
    setEditing(a); setFile(null); setRemoveImage(false); setFileKey(k => k + 1);
    setForm({ kind: a.kind, vendor: String(a.vendorId), product: a.productId ? String(a.productId) : "", title: a.title, subtitle: a.subtitle || "", badge: a.badge || "", startsAt: toLocal(a.startsAt), endsAt: toLocal(a.endsAt), sortOrder: String(a.sortOrder ?? 0), isActive: a.isActive });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function pickFile(e) {
    const f = e.target.files?.[0];
    if (!f) return setFile(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { setMsg(t("bannerBadType")); setFileKey(k => k + 1); return; }
    if (f.size > 5 * 1024 * 1024) { setMsg(t("bannerTooBig")); setFileKey(k => k + 1); return; }
    setFile(f); setRemoveImage(false);
  }

  async function save(e) {
    e.preventDefault();
    if (!form.vendor) return setMsg(t("adPickShop"));
    if (form.kind === "product" && !form.product) return setMsg(t("adPickProduct"));
    const data = new FormData();
    data.append("kind", form.kind); data.append("vendor", form.vendor);
    if (form.kind === "product") data.append("product", form.product);
    data.append("title", form.title); data.append("subtitle", form.subtitle); data.append("badge", form.badge);
    data.append("startsAt", toIso(form.startsAt)); data.append("endsAt", toIso(form.endsAt));
    data.append("sortOrder", form.sortOrder || "0"); data.append("isActive", String(form.isActive));
    if (file) data.append("image", file);
    if (editing && removeImage && !file) data.append("removeImage", "true");
    setBusy(true);
    try {
      const cfg = { headers: { "Content-Type": "multipart/form-data" } };
      const r = editing ? await api.patch(`/ads/admin/${editing._id}`, data, cfg) : await api.post("/ads/admin", data, cfg);
      setMsg(tr(r.data.message)); reset(); await load();
    } catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }
  async function toggle(a) {
    try { await api.patch(`/ads/admin/${a._id}`, { isActive: !a.isActive }); await load(); } catch (e) { setMsg(apiError(e)); }
  }
  async function remove(a) {
    if (!window.confirm(t("adConfirmDelete"))) return;
    try { const r = await api.delete(`/ads/admin/${a._id}`); setMsg(tr(r.data.message)); if (editing?._id === a._id) reset(); await load(); } catch (e) { setMsg(apiError(e)); }
  }

  const fmt = d => new Date(d).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const when = a => (!a.startsAt && !a.endsAt ? t("adAlways") : `${a.startsAt ? fmt(a.startsAt) : t("adNow")} → ${a.endsAt ? fmt(a.endsAt) : t("adUntilOff")}`);
  const live = useMemo(() => ads.filter(a => a.state === "live").length, [ads]);
  const shownImg = preview || (editing && !removeImage ? imageUrl(editing.image) : "");

  return (
    <section className="panel">
      <h2><Megaphone /> {t("adsAdmin")}</h2>
      <p className="muted">{t("adsAdminHint")}</p>

      <form className="settingsForm footerForm adForm" onSubmit={save}>
        <h3>{editing ? t("adEditing") : t("adNew")}</h3>
        <div className="adFormGrid">
          <label className="setField">{t("adKind")}
            <select value={form.kind} onChange={e => set({ kind: e.target.value, product: "" })}>
              <option value="shop">{t("adKindShop")}</option>
              <option value="product">{t("adKindProduct")}</option>
            </select>
          </label>
          <label className="setField">{t("adShop")}
            <select value={form.vendor} onChange={e => set({ vendor: e.target.value, product: "" })}>
              <option value="">{t("adChooseShop")}</option>
              {shops.map(s => <option key={s._id} value={s._id}>{shopName(s)}</option>)}
            </select>
          </label>
          {form.kind === "product" && (
            <label className="setField">{t("adProduct")}
              <select value={form.product} onChange={e => set({ product: e.target.value })} disabled={!form.vendor}>
                <option value="">{form.vendor ? t("adChooseProduct") : t("adChooseShopFirst")}</option>
                {products.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <label className="setField">{t("adHeadline")}
            <input value={form.title} maxLength={60} placeholder={t("adHeadlineHint")} onChange={e => set({ title: e.target.value })} />
          </label>
          <label className="setField">{t("adSubline")}
            <input value={form.subtitle} maxLength={120} onChange={e => set({ subtitle: e.target.value })} />
          </label>
          <label className="setField">{t("adBadge")}
            <input list="adBadges" value={form.badge} maxLength={20} onChange={e => set({ badge: e.target.value })} />
            <datalist id="adBadges">{BADGES.map(b => <option key={b} value={b} />)}</datalist>
          </label>
          <label className="setField">{t("adStart")}
            <input type="datetime-local" value={form.startsAt} onChange={e => set({ startsAt: e.target.value })} />
          </label>
          <label className="setField">{t("adEnd")}
            <input type="datetime-local" value={form.endsAt} onChange={e => set({ endsAt: e.target.value })} />
          </label>
          <label className="setField">{t("adOrder")}
            <input type="number" min="0" max="999" value={form.sortOrder} onChange={e => set({ sortOrder: e.target.value })} />
          </label>
        </div>
        <label className="setField">{t("adImage")} <small className="muted">· {t("adImageHint")}</small>
          <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={pickFile} />
        </label>
        {shownImg && (
          <div className="adPreviewRow">
            <img className="adPreviewImg" src={shownImg} alt="" />
            {editing?.image && !file && <button type="button" className="outline small" onClick={() => setRemoveImage(true)}>{t("adRemoveImage")}</button>}
          </div>
        )}
        <label className="fsCheck">
          <input type="checkbox" checked={form.isActive} onChange={e => set({ isActive: e.target.checked })} />
          <span><b>{t("adActive")}</b></span>
        </label>
        <div className="fsActions">
          <button className="primary" type="submit" disabled={busy}>{editing ? t("adSaveChanges") : <><Plus size={16} /> {t("adCreate")}</>}</button>
          {editing && <button className="outline" type="button" onClick={reset}><X size={16} /> {t("adCancelEdit")}</button>}
        </div>
      </form>

      <h3 className="adListTitle">{t("adListTitle")} <small className="muted">({t("adLiveCount", { n: live })})</small></h3>
      {ads.length === 0 && <p className="muted">{t("adNone")}</p>}
      <div className="adList">
        {ads.map(a => (
          <div className="adRow" key={a._id}>
            <div className="adThumb" style={a.image ? { backgroundImage: `url(${imageUrl(a.image)})` } : undefined}>{!a.image && (a.kind === "product" ? "🛍️" : "🏪")}</div>
            <div className="adInfo">
              <b>{a.title}</b>
              <span className="muted">{a.kind === "product" ? `${a.productName} · ` : ""}{a.shop}</span>
              <small className="muted">{when(a)}</small>
              <small className="muted"><Eye size={12} /> {t("adClicks", { n: a.clicks })} · {t("adOrderShort", { n: a.sortOrder })}</small>
            </div>
            <span className={`adState ${a.state}`}>{t("adState_" + a.state)}</span>
            <div className="fsBtns">
              <button type="button" className="outline" title={t("adEdit")} aria-label={t("adEdit")} onClick={() => edit(a)}><Pencil size={16} /></button>
              <button type="button" className="outline" title={a.isActive ? t("adPause") : t("adResume")} aria-label={a.isActive ? t("adPause") : t("adResume")} onClick={() => toggle(a)}>{a.isActive ? <Pause size={16} /> : <Play size={16} />}</button>
              <button type="button" className="outline danger" title={t("adDelete")} aria-label={t("adDelete")} onClick={() => remove(a)}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

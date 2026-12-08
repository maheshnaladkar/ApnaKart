import React, { useEffect, useMemo, useState } from "react";
import { Ticket, Search, Plus, Trash2, Store, Image as ImageIcon } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { couponTitle } from "../couponText";
import HistoryInput from "./HistoryInput";

const STATES = ["all", "active", "scheduled", "expired", "exhausted", "disabled"];
const EMPTY = { code: "", type: "percent", value: "", maxDiscount: "", minOrder: "", startsAt: "", expiresAt: "", usageLimit: "", perUserLimit: "1", description: "" };

// Discount codes. Admin: platform-wide coupons (whole cart). Vendor: coupons for their own shop's products.
// Layout: filters first, then the "create a coupon" form directly below them, then the list.
export default function CouponManager({ admin = false, setMsg, apiError, imageUrl = u => u }) {
  const { t, tr, locale } = useLang();
  const [coupons, setCoupons] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState("");
  const [state, setState] = useState("all");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);   // theme picture chosen for the new coupon
  const [fileKey, setFileKey] = useState(0);    // changes to clear the file input
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!banner) { setPreview(""); return; }
    const u = URL.createObjectURL(banner); setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [banner]);
  function pickBanner(f) {
    if (!f) return setBanner(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { setMsg(t("bannerBadType")); setFileKey(k => k + 1); return; }
    if (f.size > 5 * 1024 * 1024) { setMsg(t("bannerTooBig")); setFileKey(k => k + 1); return; }
    setBanner(f);
  }
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function load() {
    try { const r = await api.get("/coupons"); setCoupons(r.data.coupons); setLoaded(true); } catch (e) { setMsg(apiError(e)); }
  }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        code: form.code, type: form.type, value: form.value, description: form.description,
        maxDiscount: form.type === "percent" ? form.maxDiscount : "", minOrder: form.minOrder,
        usageLimit: form.usageLimit, perUserLimit: form.perUserLimit,
        // plain dates: starts at the beginning of that day, expires at the end of it (local time)
        startsAt: form.startsAt ? new Date(`${form.startsAt}T00:00:00`).toISOString() : "",
        expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : ""
      };
      const data = new FormData();
      Object.entries(body).forEach(([k, v]) => data.append(k, v));
      if (banner) data.append("banner", banner);
      const r = await api.post("/coupons", data, { headers: { "Content-Type": "multipart/form-data" } });
      setMsg(tr(r.data.message)); setForm(EMPTY); setBanner(null); setFileKey(k => k + 1); await load();
    } catch (err) { setMsg(apiError(err)); } finally { setBusy(false); }
  }
  async function toggle(c) {
    try { await api.patch(`/coupons/${c._id}`, { isActive: !c.isActive }); await load(); } catch (err) { setMsg(apiError(err)); }
  }
  async function changeBanner(c, file) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setMsg(t("bannerBadType"));
    if (file.size > 5 * 1024 * 1024) return setMsg(t("bannerTooBig"));
    const data = new FormData(); data.append("banner", file);
    try { await api.patch(`/coupons/${c._id}`, data, { headers: { "Content-Type": "multipart/form-data" } }); setMsg(t("bannerSaved")); await load(); } catch (err) { setMsg(apiError(err)); }
  }
  async function removeBanner(c) {
    try { await api.patch(`/coupons/${c._id}`, { removeBanner: true }); setMsg(t("bannerSaved")); await load(); } catch (err) { setMsg(apiError(err)); }
  }
  async function remove(c) {
    if (!window.confirm(t("confirmDeleteCoupon"))) return;
    try { const r = await api.delete(`/coupons/${c._id}`); setMsg(tr(r.data.message)); await load(); } catch (err) { setMsg(apiError(err)); }
  }

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return coupons.filter(c => (state === "all" || c.state === state) && (!needle || c.code.toLowerCase().includes(needle) || (c.shop || "").toLowerCase().includes(needle) || (c.description || "").toLowerCase().includes(needle)));
  }, [coupons, q, state]);
  const fmt = d => new Date(d).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="panel">
      <h2><Ticket /> {t("couponsTitle")}</h2>
      <p className="muted">{admin ? t("couponsHintAdmin") : t("couponsHintVendor")}</p>

      {/* filters */}
      <div className="filterBar">
        <div className="searchBox sgWrap"><Search size={16} /><HistoryInput scope="coupons" value={q} onChange={setQ} placeholder={t("searchCouponsPh")} /></div>
        <select aria-label={t("bulkStatus")} value={state} onChange={e => setState(e.target.value)}>
          {STATES.map(s => <option key={s} value={s}>{s === "all" ? t("couponStateAll") : t("couponState_" + s)}</option>)}
        </select>
      </div>

      {/* create a coupon, directly below the filters */}
      <form className="couponForm" onSubmit={create}>
        <h3><Plus size={15} /> {t("newCoupon")}</h3>
        <label>{t("couponCode")}<input required maxLength={20} value={form.code} onChange={e => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder={t("couponCodePh")} /></label>
        <label>{t("couponType")}
          <select value={form.type} onChange={e => set("type", e.target.value)}>
            <option value="percent">{t("couponPercent")}</option><option value="flat">{t("couponFlat")}</option>
          </select>
        </label>
        <label>{t("couponValue")}<input required type="number" min="1" max={form.type === "percent" ? 90 : undefined} step="any" value={form.value} onChange={e => set("value", e.target.value)} /></label>
        {form.type === "percent" && <label>{t("couponMaxDiscount")}<input type="number" min="0" value={form.maxDiscount} onChange={e => set("maxDiscount", e.target.value)} /></label>}
        <label>{t("couponMinOrder")}<input type="number" min="0" value={form.minOrder} onChange={e => set("minOrder", e.target.value)} /></label>
        <label>{t("couponStarts")}<input type="date" value={form.startsAt} onChange={e => set("startsAt", e.target.value)} /></label>
        <label>{t("couponExpires")}<input type="date" min={today} value={form.expiresAt} onChange={e => set("expiresAt", e.target.value)} /></label>
        <label>{t("couponUsageLimit")}<input type="number" min="0" step="1" value={form.usageLimit} onChange={e => set("usageLimit", e.target.value)} /></label>
        <label>{t("couponPerUser")}<input type="number" min="0" step="1" value={form.perUserLimit} onChange={e => set("perUserLimit", e.target.value)} /></label>
        <label className="wide">{t("couponDescription")}<input maxLength={120} value={form.description} onChange={e => set("description", e.target.value)} placeholder={t("couponDescriptionPh")} /></label>
        <div className="wide bannerPick">
          <span>{t("bannerLabel")}</span>
          <small className="muted">{t("bannerHint")}</small>
          <div className="bannerRow">
            <label className="upload"><ImageIcon size={16} /> {banner ? banner.name : t("bannerChoose")}
              <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={e => pickBanner(e.target.files[0])} />
            </label>
            {banner && <button type="button" className="outline small" onClick={() => { setBanner(null); setFileKey(k => k + 1); }}>{t("removeImage")}</button>}
          </div>
          {preview && <div className="bannerPreview"><img src={preview} alt={t("bannerPreview")} /><span className="bpCode">{form.code || "CODE"}</span></div>}
        </div>
        <button className="primary" disabled={busy}><Plus size={16} /> {t("createCoupon")}</button>
      </form>

      {/* list */}
      {loaded && shown.length === 0 ? <p className="muted">{t("noCoupons")}</p> : (
        <div className="mgmtList">
          {shown.map(c => (
            <div className={`mgmtRow couponRow ${c.state === "active" ? "" : "dim"}`} key={c._id}>
              {c.banner ? <img className="couponThumb" src={imageUrl(c.banner)} alt="" /> : <div className="thumb"><Ticket size={18} /></div>}
              <div className="mgmtInfo">
                <b className="code">{c.code}</b>
                <small>{couponTitle(c, t)}{c.minOrder > 0 ? ` · ${t("couponMinOrderShort", { n: c.minOrder })}` : ""}</small>
                {c.description && <small>{c.description}</small>}
                <span>
                  <span className={`stockTag ${c.state === "active" ? "ok" : c.state === "scheduled" ? "info" : "out"}`}>{t("couponState_" + c.state)}</span>{" "}
                  <span className="shopTag"><Store size={12} /> {c.shop || t("couponScopeAll")}</span>{" "}
                  <span className="shopTag">{c.usageLimit > 0 ? t("couponUsesOf", { n: c.usedCount, m: c.usageLimit }) : t("couponUses", { n: c.usedCount })}</span>
                  {c.expiresAt && <small> {t("couponUntil", { date: fmt(c.expiresAt) })}</small>}
                </span>
              </div>
              <div className="mgmtBtns">
                <label className="outline small bannerBtn"><ImageIcon size={13} /> {c.banner ? t("bannerChange") : t("bannerAdd")}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { changeBanner(c, e.target.files[0]); e.target.value = ""; }} />
                </label>
                {c.banner && <button className="outline small" onClick={() => removeBanner(c)}>{t("removeImage")}</button>}
                <button className="outline small" onClick={() => toggle(c)}>{c.isActive ? t("couponTurnOff") : t("couponTurnOn")}</button>
                <button className="outline small danger" aria-label={t("del")} onClick={() => remove(c)}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

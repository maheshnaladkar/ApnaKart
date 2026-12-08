import React, { useEffect, useState } from "react";
import { Store, Image as ImageIcon } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import ShopCard, { dayName } from "./ShopCard";
import PinLocationButton from "./PinLocationButton";

// Vendor's shop profile: logo, banner, about text, opening hours + days, delivery radius.
export default function ShopProfile({ imageUrl, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [shop, setShop] = useState(null);
  const [form, setForm] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [busy, setBusy] = useState(false);

  function apply(s) {
    setShop(s);
    setForm({ description: s.description, openTime: s.openTime, closeTime: s.closeTime, openDays: s.openDays, deliveryRadiusKm: String(s.deliveryRadiusKm), city: s.city || "", pincode: s.pincode || "", lat: s.lat ?? null, lng: s.lng ?? null, prepMinutes: String(s.prepMinutes ?? 15) });
    setLogoFile(null); setBannerFile(null); setRemoveLogo(false); setRemoveBanner(false);
  }
  useEffect(() => { api.get("/vendor/shop").then(r => apply(r.data.shop)).catch(e => setMsg(apiError(e))); }, []);

  // Object URLs for the chosen-but-not-yet-saved pictures
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  useEffect(() => { if (!logoFile) { setLogoUrl(""); return; } const u = URL.createObjectURL(logoFile); setLogoUrl(u); return () => URL.revokeObjectURL(u); }, [logoFile]);
  useEffect(() => { if (!bannerFile) { setBannerUrl(""); return; } const u = URL.createObjectURL(bannerFile); setBannerUrl(u); return () => URL.revokeObjectURL(u); }, [bannerFile]);

  if (!form) return <p className="muted">{t("dashLoading")}</p>;

  const toggleDay = d => setForm(f => ({ ...f, openDays: f.openDays.includes(d) ? f.openDays.filter(x => x !== d) : [...f.openDays, d].sort() }));
  const resolve = x => (x.startsWith("blob:") ? x : imageUrl(x));
  const preview = {
    ...shop, ...form, deliveryRadiusKm: form.deliveryRadiusKm || shop.deliveryRadiusKm,
    logo: removeLogo ? "" : logoUrl || shop.logo, banner: removeBanner ? "" : bannerUrl || shop.banner
  };

  async function save(e) {
    e.preventDefault(); setBusy(true);
    const data = new FormData();
    data.append("description", form.description);
    data.append("openTime", form.openTime); data.append("closeTime", form.closeTime);
    data.append("openDays", form.openDays.join(","));
    data.append("deliveryRadiusKm", form.deliveryRadiusKm);
    data.append("city", form.city || ""); data.append("pincode", form.pincode || "");
    data.append("prepMinutes", form.prepMinutes || "");
    data.append("lat", form.lat ?? ""); data.append("lng", form.lng ?? "");
    if (logoFile) data.append("logo", logoFile);
    if (bannerFile) data.append("banner", bannerFile);
    if (removeLogo && !logoFile) data.append("removeLogo", "true");
    if (removeBanner && !bannerFile) data.append("removeBanner", "true");
    try {
      const r = await api.put("/vendor/shop", data, { headers: { "Content-Type": "multipart/form-data" } });
      apply(r.data.shop); setMsg(tr(r.data.message) || t("shopSaved"));
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }

  const imageField = (label, hint, file, setFile, current, removed, setRemoved) => (
    <div className="imgField">
      <b>{label}</b><small className="muted">{hint}</small>
      <div className="inlineBtns">
        <label className="outline small fileBtn"><ImageIcon size={13} /> {t("shopChooseImage")}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { setFile(e.target.files[0] || null); setRemoved(false); e.target.value = ""; }} />
        </label>
        {(file || (current && !removed)) && <button type="button" className="outline small danger" onClick={() => { setFile(null); setRemoved(true); }}>{t("shopRemove")}</button>}
      </div>
    </div>
  );

  return (
    <div className="twoCol shopProfile">
      <section className="panel">
        <h2><Store /> {t("shopTitle")}</h2>
        <p className="muted">{t("shopIntro")}</p>
        <form onSubmit={save}>
          {imageField(t("shopLogo"), t("shopLogoHint"), logoFile, setLogoFile, shop.logo, removeLogo, setRemoveLogo)}
          {imageField(t("shopBanner"), t("shopBannerHint"), bannerFile, setBannerFile, shop.banner, removeBanner, setRemoveBanner)}
          <label>{t("shopDescription")}<input maxLength="300" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder={t("shopDescriptionPh")} /></label>
          <div className="twoFields">
            <label>{t("shopOpensAt")}<input required type="time" value={form.openTime} onChange={e => setForm({ ...form, openTime: e.target.value })} /></label>
            <label>{t("shopClosesAt")}<input required type="time" value={form.closeTime} onChange={e => setForm({ ...form, closeTime: e.target.value })} /></label>
          </div>
          <div className="imgField">
            <b>{t("shopOpenDays")}</b>
            <div className="chips">
              {[1, 2, 3, 4, 5, 6, 0].map(d => <button type="button" key={d} className={`chip ${form.openDays.includes(d) ? "on" : ""}`} onClick={() => toggleDay(d)}>{dayName(d, locale)}</button>)}
            </div>
          </div>
          <label>{t("shopRadius")}<input required type="number" min="0.5" max="50" step="0.5" value={form.deliveryRadiusKm} onChange={e => setForm({ ...form, deliveryRadiusKm: e.target.value })} /></label>
          <div className="twoFields">
            <label>{t("shopCity")}<input maxLength={40} value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} placeholder="Pune" /></label>
            <label>{t("shopPincode")}<input inputMode="numeric" pattern="\d{6}" maxLength={6} value={form.pincode} onChange={e => setForm({ ...form, pincode: e.target.value.replace(/\D/g, "") })} placeholder="411001" /></label>
          </div>
          <label>{t("shopPrepMinutes")}<input type="number" min="1" max="240" step="1" value={form.prepMinutes} onChange={e => setForm({ ...form, prepMinutes: e.target.value })} /></label>
          <small className="muted">{t("shopPrepHint")}</small>
          <div className="imgField">
            <b>{t("shopPinTitle")}</b>
            <PinLocationButton pin={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null} onPin={p => setForm({ ...form, lat: p ? p.lat : null, lng: p ? p.lng : null })} />
            <small className="muted">{t("shopPinHint")}</small>
          </div>
          <small className="muted">{t("shopAreaHint")}</small>
          <small className="muted">{t("shopRadiusHint")}</small>
          <small className="muted">{t("shopNameHint")}</small>
          <button className="primary" disabled={busy || form.openDays.length === 0}>{t("shopSave")}</button>
        </form>
      </section>
      <section className="panel">
        <h2>{t("shopPreview")}</h2>
        <ShopCard shop={preview} imageUrl={resolve} />
      </section>
    </div>
  );
}

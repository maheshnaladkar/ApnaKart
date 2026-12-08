import React, { useState } from "react";
import PinLocationButton from "./PinLocationButton";
import { ArrowLeft, MapPin, Plus, Pencil, Trash2, Star } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const emptyAddr = { label: "Home", line: "", phone: "", isDefault: false, lat: null, lng: null };

// Profile: name / phone (and shop name for vendors), saved addresses for customers, and password change.
export default function ProfilePage({ user, onUserChange, onBack, setMsg, apiError }) {
  const { t, tr } = useLang();
  const [form, setForm] = useState({ name: user.name || "", phone: user.phone || "", shopName: user.shopName || "", address: user.address || "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [addr, setAddr] = useState(null); // null = closed, otherwise the address being added/edited
  const [busy, setBusy] = useState(false);
  const isCustomer = user.role === "customer";
  const addresses = user.addresses || [];

  const labelText = l => ({ Home: t("labelHome"), Work: t("labelWork"), Other: t("labelOther") }[l] || l);
  const setUserAddresses = list => onUserChange({ ...user, addresses: list });

  async function saveProfile(e) {
    e.preventDefault(); setBusy(true);
    try {
      const body = { name: form.name, phone: form.phone };
      if (user.role === "vendor") body.shopName = form.shopName;
      if (!isCustomer) body.address = form.address;
      const r = await api.patch("/auth/profile", body);
      onUserChange({ ...user, ...r.data.user, addresses: user.addresses });
      setMsg(tr(r.data.message));
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }

  async function savePassword(e) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api.post("/auth/change-password", pw);
      if (r.data.token) localStorage.setItem("gd_token", r.data.token); // other devices are signed out; this one stays in
      setPw({ currentPassword: "", newPassword: "" }); setMsg(tr(r.data.message));
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }

  async function saveAddress(e) {
    e.preventDefault(); setBusy(true);
    try {
      const body = { label: addr.label, line: addr.line, phone: addr.phone, isDefault: addr.isDefault, lat: addr.lat ?? null, lng: addr.lng ?? null };
      const r = addr.id ? await api.put(`/auth/addresses/${addr.id}`, body) : await api.post("/auth/addresses", body);
      setUserAddresses(r.data.addresses); setAddr(null); setMsg(tr(r.data.message));
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }
  async function removeAddress(a) {
    if (!window.confirm(t("confirmDeleteAddress"))) return;
    try { const r = await api.delete(`/auth/addresses/${a.id}`); setUserAddresses(r.data.addresses); setMsg(tr(r.data.message)); } catch (er) { setMsg(apiError(er)); }
  }
  async function makeDefault(a) {
    try { const r = await api.patch(`/auth/addresses/${a.id}/default`); setUserAddresses(r.data.addresses); } catch (er) { setMsg(apiError(er)); }
  }

  return (
    <div className="profilePage">
      <button className="outline small" onClick={onBack}><ArrowLeft size={15} /> {t("backToHome")}</button>
      <h2>{t("myProfile")}</h2>

      <div className="twoCol">
        <section className="panel">
          <h2>{t("profileDetails")}</h2>
          <form onSubmit={saveProfile}>
            <label>{t("fullName")}<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
            <label>{t("email")}<input value={user.email} disabled /></label>
            <label>{t("mobile")}<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder={t("mobilePh")} /></label>
            {user.role === "vendor" && <label>{t("shopName")}<input required value={form.shopName} onChange={e => setForm({ ...form, shopName: e.target.value })} /></label>}
            {!isCustomer && <label>{t("contactAddress")}<input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label>}
            <button className="primary" disabled={busy}>{t("saveProfile")}</button>
          </form>
        </section>

        <section className="panel">
          <h2>{t("changePassword")}</h2>
          <form onSubmit={savePassword}>
            <label>{t("currentPassword")}<input required type="password" autoComplete="current-password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} /></label>
            <label>{t("newPassword")}<input required minLength="8" type="password" autoComplete="new-password" value={pw.newPassword} onChange={e => setPw({ ...pw, newPassword: e.target.value })} placeholder={t("passwordPh")} /></label>
            <button className="primary" disabled={busy}>{t("changePassword")}</button>
          </form>
        </section>
      </div>

      {isCustomer && (
        <section className="panel addrPanel">
          <div className="addrHead">
            <h2><MapPin size={20} /> {t("savedAddresses")}</h2>
            {!addr && <button className="primary small" onClick={() => setAddr({ ...emptyAddr, isDefault: addresses.length === 0 })}><Plus size={14} /> {t("addAddress")}</button>}
          </div>

          {addr && (
            <form className="addrForm" onSubmit={saveAddress}>
              <div className="chips">
                {["Home", "Work", "Other"].map(l => (
                  <button type="button" key={l} className={`chip ${addr.label === l ? "on" : ""}`} onClick={() => setAddr({ ...addr, label: l })}>{labelText(l)}</button>
                ))}
              </div>
              <label>{t("addressLabel")}<input maxLength="30" value={addr.label} onChange={e => setAddr({ ...addr, label: e.target.value })} placeholder={t("addressLabelPh")} /></label>
              <label>{t("addressLine")}<input required value={addr.line} onChange={e => setAddr({ ...addr, line: e.target.value })} placeholder={t("addressLinePh")} /></label>
              <label>{t("addressPhone")}<input value={addr.phone} onChange={e => setAddr({ ...addr, phone: e.target.value })} placeholder={t("mobilePh")} /></label>
              <PinLocationButton pin={addr.lat != null && addr.lng != null ? { lat: addr.lat, lng: addr.lng } : null} onPin={p => setAddr({ ...addr, lat: p ? p.lat : null, lng: p ? p.lng : null })} />
              <label className="check"><input type="checkbox" checked={addr.isDefault} onChange={e => setAddr({ ...addr, isDefault: e.target.checked })} /> {t("makeDefault")}</label>
              <div className="inlineBtns">
                <button className="primary small" disabled={busy}>{t("saveAddress")}</button>
                <button type="button" className="outline small" onClick={() => setAddr(null)}>{t("cancelEdit")}</button>
              </div>
            </form>
          )}

          {addresses.length === 0 && !addr && <p className="muted">{t("noAddresses")}</p>}
          <div className="addrList">
            {addresses.map(a => (
              <div className={`addrCard ${a.isDefault ? "default" : ""}`} key={a.id}>
                <div>
                  <b>{labelText(a.label)}</b>{a.isDefault && <span className="defaultTag">{t("defaultTag")}</span>}
                  <p>{a.line}</p>
                  {a.lat != null && <small className="muted">📍 {t("pinSaved")}</small>}
                  {a.phone && <small>{a.phone}</small>}
                </div>
                <div className="inlineBtns">
                  {!a.isDefault && <button className="outline small" onClick={() => makeDefault(a)}><Star size={13} /> {t("makeDefault")}</button>}
                  <button className="outline small" onClick={() => setAddr({ ...a })}><Pencil size={13} /> {t("editAddress")}</button>
                  <button className="outline small danger" onClick={() => removeAddress(a)}><Trash2 size={13} /> {t("deleteAddress")}</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import React, { useEffect, useState } from "react";
import api from "../api";
import { useLang } from "../i18n";
import { Modal } from "./Reviews";
import PhotoPicker from "./PhotoPicker";
import { pname } from "../productName";
import { fmtNum } from "../units";

// Customer: return items from a delivered order. Pick the items (and how many), say why, and add photos of the item.
export default function ReturnRequestModal({ order, onClose, onDone, setMsg, apiError }) {
  const { t, tr, lang, locale } = useLang();
  const [info, setInfo] = useState(null);
  const [pick, setPick] = useState({});      // item id -> quantity text ("" = not returning)
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/returns/eligibility/${order._id}`).then(r => setInfo(r.data)).catch(e => { setMsg(apiError(e)); onClose(); });
  }, [order._id]);

  const chosen = info ? info.items.filter(i => Number(pick[i.id]) > 0) : [];
  const total = chosen.reduce((s, i) => s + Number(pick[i.id]) * i.unitPrice, 0);
  const toggle = i => setPick(p => ({ ...p, [i.id]: p[i.id] ? "" : String(i.maxQty) }));
  const setQty = (i, v) => setPick(p => ({ ...p, [i.id]: v }));

  async function submit(e) {
    e.preventDefault();
    if (!chosen.length) return setMsg(t("rtPickItems"));
    for (const i of chosen) if (Number(pick[i.id]) > i.maxQty + 1e-9) return setMsg(t("rtQtyTooMany", { n: fmtNum(i.maxQty), name: pname(i, lang) }));
    if (!reason) return setMsg(t("rtPickReason"));
    if (reason === "other" && note.trim().length < 3) return setMsg(t("rtDescribe"));
    if (!photos.length) return setMsg(t("rtNeedPhoto"));
    const fd = new FormData();
    fd.append("orderId", order._id);
    fd.append("reason", reason);
    fd.append("note", note.trim());
    fd.append("items", JSON.stringify(chosen.map(i => ({ id: i.id, quantity: Number(pick[i.id]) }))));
    photos.forEach(f => fd.append("photos", f));
    setBusy(true);
    try {
      const r = await api.post("/returns", fd);
      setMsg(tr(r.data.message));
      onDone?.(r.data.returns);
    } catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={`${t("rtReturnItems")} · #${order._id.slice(-6).toUpperCase()}`} onClose={onClose}>
      {!info ? <p className="muted">…</p> : !info.allowed ? <p className="muted">{tr(info.reason)}</p> : (
        <form className="returnForm" onSubmit={submit}>
          <p className="muted">{t("rtIntro", { days: info.windowDays, date: info.deadline ? new Date(info.deadline).toLocaleDateString(locale, { day: "numeric", month: "short" }) : "" })}</p>
          <fieldset>
            <legend>{t("rtWhichItems")}</legend>
            {info.items.map(i => {
              const on = !!pick[i.id];
              return (
                <div className={`rtItem ${on ? "on" : ""}`} key={i.id}>
                  <label className="rtCheck">
                    <input type="checkbox" checked={!!pick[i.id]} onChange={() => toggle(i)} />
                    <span><b>{pname(i, lang)}</b><small>₹{i.unitPrice}{i.unit ? ` / ${i.unit}` : ""} · {t("rtCanReturn", { n: fmtNum(i.maxQty), unit: i.unit || "" })}</small></span>
                  </label>
                  {pick[i.id] !== undefined && pick[i.id] !== "" && (
                    <input className="rtQty" type="number" min={i.unit ? "0.05" : "1"} max={i.maxQty} step={i.unit ? "any" : "1"} value={pick[i.id]} aria-label={t("rtQty")} onChange={e => setQty(i, e.target.value)} />
                  )}
                </div>
              );
            })}
          </fieldset>
          <label>{t("rtReason")}
            <select value={reason} onChange={e => setReason(e.target.value)} required>
              <option value="">{t("rtChooseReason")}</option>
              {info.reasons.map(r => <option key={r} value={r}>{t("rtR_" + r)}</option>)}
            </select>
          </label>
          <label>{t("rtNote")}{reason === "other" ? " *" : ""}
            <textarea rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder={t("rtNotePh")} />
          </label>
          <PhotoPicker files={photos} onChange={setPhotos} max={info.maxPhotos} setMsg={setMsg} label={`${t("rtPhotos")} *`} />
          <div className="rtTotal"><span>{t("rtReturnValue")}</span><b>₹{Math.round(total * 100) / 100}</b></div>
          <div className="modalFoot">
            <button type="button" className="outline" onClick={onClose}>{t("rtCancel")}</button>
            <button type="submit" className="primary" disabled={busy}>{busy ? "…" : t("rtSubmit")}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

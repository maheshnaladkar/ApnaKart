import React, { useEffect, useState } from "react";
import { PackageX, PackageMinus, ArrowLeftRight, Clock } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { Modal } from "./Reviews";
import PhotoPicker from "./PhotoPicker";
import { pname } from "../productName";
import { fmtNum } from "../units";

const ICONS = { missing_item: PackageMinus, damaged: PackageX, wrong_item: ArrowLeftRight, delayed: Clock };
const ITEM_TYPES = ["missing_item", "damaged", "wrong_item"];

// Customer: report a problem with an order (missing item, damaged product, wrong product or late delivery), with photos.
// The server decides what can be reported for this order right now and says why not when it cannot.
export default function IssueReportModal({ order, onClose, onDone, setMsg, apiError }) {
  const { t, tr, lang, locale } = useLang();
  const [info, setInfo] = useState(null);
  const [type, setType] = useState("");
  const [pick, setPick] = useState({});   // item id -> how many are affected ("" = not affected)
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/issues/eligibility/${order._id}`).then(r => {
      setInfo(r.data);
      const first = Object.keys(r.data.types).find(k => r.data.types[k].allowed);
      if (first) setType(first);
    }).catch(e => { setMsg(apiError(e)); onClose(); });
  }, [order._id]);

  const isItem = ITEM_TYPES.includes(type);
  const minPhotos = info && type ? info.minPhotos[type] : 0;
  const chosen = info && isItem ? info.items.filter(i => Number(pick[i.id]) > 0) : [];
  const toggle = i => setPick(p => ({ ...p, [i.id]: p[i.id] ? "" : String(i.ordered) }));

  async function submit(e) {
    e.preventDefault();
    if (!type) return setMsg(t("isPickType"));
    if (isItem && !chosen.length) return setMsg(t("isPickItems"));
    for (const i of chosen) if (Number(pick[i.id]) > i.ordered + 1e-9) return setMsg(t("isQtyTooMany", { n: fmtNum(i.ordered), name: pname(i, lang) }));
    if (type === "missing_item" && note.trim().length < 3) return setMsg(t("isDescribeMissing"));
    if (photos.length < minPhotos) return setMsg(t("isNeedPhoto"));
    const fd = new FormData();
    fd.append("orderId", order._id);
    fd.append("type", type);
    fd.append("note", note.trim());
    if (isItem) fd.append("items", JSON.stringify(chosen.map(i => ({ id: i.id, quantity: Number(pick[i.id]) }))));
    photos.forEach(f => fd.append("photos", f));
    setBusy(true);
    try {
      const r = await api.post("/issues", fd);
      setMsg(tr(r.data.message));
      onDone?.(r.data.issues);
    } catch (err) { setMsg(apiError(err)); }
    finally { setBusy(false); }
  }

  const anyAllowed = info && Object.values(info.types).some(x => x.allowed);
  const when = d => d ? new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

  return (
    <Modal title={`${t("isReportBtn")}  #${order._id.slice(-6).toUpperCase()}`} onClose={onClose}>
      {!info ? <p className="muted"></p> : (
        <form className="returnForm issueForm" onSubmit={submit}>
          <fieldset>
            <legend>{t("isWhatWrong")}</legend>
            <div className="issueTypes">
              {Object.keys(info.types).map(k => {
                const Icon = ICONS[k], x = info.types[k];
                return (
                  <label key={k} className={`issueType ${type === k ? "on" : ""} ${x.allowed ? "" : "off"}`} title={x.allowed ? "" : tr(x.reason)}>
                    <input type="radio" name="issueType" value={k} disabled={!x.allowed} checked={type === k} onChange={() => { setType(k); setPick({}); }} />
                    <Icon size={18} />
                    <span><b>{t("isT_" + k)}</b><small>{x.allowed ? t("isTD_" + k) : tr(x.reason)}</small></span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          {!anyAllowed && <p className="muted">{t("isNothingToReport")}</p>}

          {type === "delayed" && (
            <p className="issueLate">{t("isLateBy", { time: when(info.delay.promisedBy), min: fmtNum(info.delay.lateMinutes ?? 0) })}</p>
          )}

          {isItem && (
            <fieldset>
              <legend>{t("isWhichItems")}</legend>
              {info.items.map(i => (
                <div className={`rtItem ${pick[i.id] ? "on" : ""}`} key={i.id}>
                  <label className="rtCheck">
                    <input type="checkbox" checked={!!pick[i.id]} onChange={() => toggle(i)} />
                    <span><b>{pname(i, lang)}</b><small>{t("isOrdered", { n: fmtNum(i.ordered), unit: i.unit || "" })}</small></span>
                  </label>
                  {pick[i.id] !== undefined && pick[i.id] !== "" && (
                    <input className="rtQty" type="number" min={i.unit ? "0.05" : "1"} max={i.ordered} step={i.unit ? "any" : "1"} value={pick[i.id]} aria-label={t("isHowMany")} onChange={e => setPick(p => ({ ...p, [i.id]: e.target.value }))} />
                  )}
                </div>
              ))}
            </fieldset>
          )}

          {type && (
            <>
              <label>{t("isNote")}{type === "missing_item" ? " *" : ""}
                <textarea rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder={t("isNotePh_" + type)} />
              </label>
              <PhotoPicker files={photos} onChange={setPhotos} max={info.maxPhotos} setMsg={setMsg} label={`${t("isPhotos")}${minPhotos ? " *" : ` (${t("isOptional")})`}`} />
              {type !== "delayed" && info.deadline && <small className="muted">{t("isIntro", { days: info.windowDays })}</small>}
            </>
          )}
          <div className="modalFoot">
            <button type="button" className="outline" onClick={onClose}>{t("rtCancel")}</button>
            <button type="submit" className="primary" disabled={busy || !type}>{busy ? "" : t("isSubmit")}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

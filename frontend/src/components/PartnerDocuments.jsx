import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, Clock, AlertTriangle, CheckCircle, Upload, Lock, FileText, Truck } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DocFile from "./DocFile";

const DOC_ICON = { missing: Upload, pending: Clock, approved: CheckCircle, rejected: AlertTriangle, expired: AlertTriangle };

// The partner's verification centre: vehicle, the four mandatory documents and their review status.
export default function PartnerDocuments({ data, setData, onChanged, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [veh, setVeh] = useState({ type: "", number: "" });
  const [savingVeh, setSavingVeh] = useState(false);
  const fmt = d => new Date(d).toLocaleDateString(locale);

  useEffect(() => { if (data) setVeh({ type: data.vehicle.type, number: data.vehicle.number }); }, [data?.vehicle.type, data?.vehicle.number]);
  if (!data) return <p className="muted">{t("loadingFile")}</p>;

  async function saveVehicle(e) {
    e.preventDefault(); setSavingVeh(true);
    try {
      const r = await api.put("/partner/vehicle", { vehicleType: veh.type, vehicleNumber: veh.number });
      setData(r.data); setMsg(tr(r.data.message));
    } catch (er) { setMsg(apiError(er)); } finally { setSavingVeh(false); }
  }
  const afterUpload = r => { setData(r); onChanged?.(); };

  return (
    <div className="partnerDocs">
      <p className="privateNote"><Lock size={13} /> {t("privateNote")}</p>

      <form className="vehicleBox" onSubmit={saveVehicle}>
        <h3><Truck size={16} /> {t("vehicleTitle")}</h3>
        <div className="twoFields">
          <label>{t("vehicleType")}
            <select required value={veh.type} onChange={e => setVeh(v => ({ ...v, type: e.target.value }))}>
              <option value="">{t("chooseOne")}</option>
              {["scooter", "motorcycle", "other"].map(v => <option key={v} value={v}>{t("veh_" + v)}</option>)}
            </select>
          </label>
          <label>{t("vehicleNumber")}
            <input required maxLength={15} value={veh.number} onChange={e => setVeh(v => ({ ...v, number: e.target.value.toUpperCase() }))} placeholder={t("vehicleNumberPh")} />
          </label>
        </div>
        <button className="outline small" disabled={savingVeh || !veh.type || !veh.number.trim()}>{t("saveVehicle")}</button>
      </form>

      <div className="docGrid">
        {data.documents.map(d => (
          <DocCard key={d.type} d={d} fmt={fmt} onDone={afterUpload} setMsg={setMsg} apiError={apiError} />
        ))}
      </div>
    </div>
  );
}

function DocCard({ d, fmt, onDone, setMsg, apiError }) {
  const { t, tr } = useLang();
  const [file, setFile] = useState(null);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const Icon = DOC_ICON[d.state] || Upload;
  const locked = d.state === "approved";
  const photoOnly = d.type === "selfie";
  const today = new Date().toISOString().slice(0, 10);

  async function upload(e) {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    if (d.expiry) fd.append("expiresOn", expiry);
    setBusy(true);
    try {
      const r = await api.post(`/partner/documents/${d.type}`, fd);
      setFile(null); setExpiry(""); if (input.current) input.current.value = "";
      setMsg(tr(r.data.message)); onDone(r.data);
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }

  return (
    <section className={`docCard ${d.state}`}>
      <div className="docHead">
        <div>
          <b>{t("doc_" + d.type)}</b>
          <small>{t("docHint_" + d.type)}</small>
        </div>
        <span className={`docPill ${d.state}`}><Icon size={13} /> {t("docState_" + d.state)}</span>
      </div>

      {d.uploaded && (
        <div className="docBody">
          <DocFile path={`/partner/documents/${d.type}/file`} mime={d.mime} name={d.originalName} reloadKey={d.uploadedAt} />
          <div className="docMeta">
            <small><FileText size={11} /> {d.originalName}</small>
            {d.uploadedAt && <small>{t("docUploadedOn", { date: fmt(d.uploadedAt) })}</small>}
            {d.expiresOn && <small>{t("docValidUntil", { date: fmt(d.expiresOn) })}</small>}
          </div>
        </div>
      )}

      {d.state === "rejected" && d.note && <p className="docNote">{t("docAdminNote", { note: d.note })}</p>}

      {locked ? (
        <small className="muted"><ShieldCheck size={12} /> {t("docLocked")}</small>
      ) : (
        <form className="docForm" onSubmit={upload}>
          {d.expiry && (
            <label>{t("docExpiry")}
              <input type="date" required min={today} value={expiry} onChange={e => setExpiry(e.target.value)} />
            </label>
          )}
          <input ref={input} type="file" required accept={photoOnly ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"}
            capture={photoOnly ? "user" : undefined} onChange={e => setFile(e.target.files?.[0] || null)} aria-label={t("docChoose")} />
          <small className="muted">{photoOnly ? t("docPhotoFormats") : t("docFormats")}</small>
          <button className="primary small" disabled={busy || !file || (d.expiry && !expiry)}>
            <Upload size={14} /> {busy ? t("docUploading") : d.uploaded ? t("docUploadAgain") : t("docUpload")}
          </button>
        </form>
      )}
    </section>
  );
}

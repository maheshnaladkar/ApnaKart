import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, Clock, AlertTriangle, CheckCircle, Upload, Lock, FileText, FileCheck2 } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DocFile from "./DocFile";

const DOC_ICON = { missing: Upload, pending: Clock, approved: CheckCircle, rejected: AlertTriangle, expired: AlertTriangle };

// The vendor's shop-document centre: licence, FSSAI, owner ID, shop photo and (optional) GST, with the review status of each.
// Shown inside the vendor dashboard, and on its own while the shop is still waiting for Admin's approval.
export default function ShopDocuments({ data, setData, setMsg, apiError }) {
  const { t, locale } = useLang();
  const fmt = d => new Date(d).toLocaleDateString(locale);
  if (!data) return <p className="muted">{t("loadingFile")}</p>;
  const v = data.verification;
  const pct = Math.round((v.approved / (v.total || 1)) * 100);
  return (
    <div className="sdWrap">
      <div className={`sdBanner ${v.status}`}>
        <FileCheck2 size={26} />
        <div>
          <b>{t("sdTitle_" + v.status)}</b>
          <small>{t("sdText_" + v.status)}</small>
          <div className="sdBar" aria-label={t("sdProgress", { n: v.approved, total: v.total })}><span style={{ width: pct + "%" }} /></div>
          <small>{t("sdProgress", { n: v.approved, total: v.total })}</small>
        </div>
      </div>
      <p className="privateNote"><Lock size={13} /> {t("sdIntro")}</p>
      <div className="docGrid">
        {data.documents.map(d => <ShopDocCard key={d.type} d={d} fmt={fmt} onDone={setData} setMsg={setMsg} apiError={apiError} />)}
      </div>
    </div>
  );
}

function ShopDocCard({ d, fmt, onDone, setMsg, apiError }) {
  const { t, tr } = useLang();
  const [file, setFile] = useState(null);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const Icon = DOC_ICON[d.state] || Upload;
  const locked = d.state === "approved";
  const today = new Date().toISOString().slice(0, 10);

  async function upload(e) {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    if (d.expiry) fd.append("expiresOn", expiry);
    setBusy(true);
    try {
      const r = await api.post(`/shop-docs/${d.type}`, fd);
      setFile(null); setExpiry(""); if (input.current) input.current.value = "";
      setMsg(tr(r.data.message)); onDone(r.data);
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }

  return (
    <section className={`docCard ${d.state}`}>
      <div className="docHead">
        <div>
          <b>{t("doc_" + d.type)}<span className={`reqTag ${d.required ? "" : "opt"}`}>{d.required ? t("sdRequired") : t("sdOptional")}</span></b>
          <small>{t("docHint_" + d.type)}</small>
        </div>
        <span className={`docPill ${d.state}`}><Icon size={13} /> {t("docState_" + d.state)}</span>
      </div>
      {d.uploaded && (
        <div className="docBody">
          <DocFile path={`/shop-docs/${d.type}/file`} mime={d.mime} name={d.originalName} reloadKey={d.uploadedAt} />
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
          <input ref={input} type="file" required accept={d.photoOnly ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,application/pdf"}
            capture={d.photoOnly ? "environment" : undefined} onChange={e => setFile(e.target.files?.[0] || null)} aria-label={t("docChoose")} />
          <small className="muted">{d.photoOnly ? t("docPhotoFormats") : t("docFormats")}</small>
          <button className="primary small" disabled={busy || !file || (d.expiry && !expiry)}>
            <Upload size={14} /> {busy ? t("docUploading") : d.uploaded ? t("docUploadAgain") : t("docUpload")}
          </button>
        </form>
      )}
    </section>
  );
}

// Loads and shows the documents on its own (used while the shop waits for approval, before the dashboard is unlocked)
export function ShopDocumentsPage({ setMsg, apiError }) {
  const [data, setData] = useState(null);
  useEffect(() => { api.get("/shop-docs").then(r => setData(r.data)).catch(e => setMsg?.(apiError?.(e))); }, []);
  return <ShopDocuments data={data} setData={setData} setMsg={setMsg} apiError={apiError} />;
}

import React, { useEffect, useState } from "react";
import { CheckCircle, XCircle, FileText, X } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DocFile from "./DocFile";
import { Badge } from "./DataTable";

const TONE = { approved: "ok", pending: "warn", rejected: "bad", expired: "bad", missing: "muted", incomplete: "muted" };

// Admin: review one shop's documents. Approve each one, or send it back with a reason the shop can read.
export default function AdminShopDocs({ vendor, onClose, onChanged, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [data, setData] = useState(null);
  const [noteFor, setNoteFor] = useState(null);
  const [note, setNote] = useState("");
  const fmt = d => new Date(d).toLocaleDateString(locale);

  useEffect(() => {
    setData(null); setNoteFor(null);
    api.get(`/admin/vendors/${vendor._id}/documents`).then(r => setData(r.data)).catch(e => setMsg(apiError(e)));
  }, [vendor._id]);

  async function decide(kind, decision) {
    try {
      const r = await api.patch(`/admin/vendors/${vendor._id}/documents/${kind}`, { decision, note: decision === "rejected" ? note : undefined });
      setData(d => ({ ...d, ...r.data })); setNoteFor(null); setNote(""); setMsg(tr(r.data.message)); onChanged?.();
    } catch (e) { setMsg(apiError(e)); }
  }

  return (
    <section className="panel adminShopDocs">
      <div className="dashHead"><h2><FileText /> {t("sdDocsOf", { name: vendor.shopName || vendor.name })}</h2>
        <button type="button" className="outline small" onClick={onClose}><X size={14} /> {t("sdClose")}</button></div>
      {!data ? <p className="muted">{t("loadingFile")}</p> : data.documents.map(d => (
        <div className="vdocRow" key={d.type}>
          <div>
            <b>{t("doc_" + d.type)}</b><span className={`reqTag ${d.required ? "" : "opt"}`}>{d.required ? t("sdRequired") : t("sdOptional")}</span>{" "}
            <Badge tone={TONE[d.state] || "muted"}>{d.uploaded ? t("docState_" + d.state) : t("sdNoDocs")}</Badge>
            {d.uploaded && (
              <div className="docBody">
                <DocFile path={`/admin/vendors/${vendor._id}/documents/${d.type}/file`} mime={d.mime} name={d.originalName} reloadKey={d.uploadedAt} />
                <div className="docMeta">
                  <small><FileText size={11} /> {d.originalName}</small>
                  {d.uploadedAt && <small>{t("docUploadedOn", { date: fmt(d.uploadedAt) })}</small>}
                  {d.expiresOn && <small>{t("docValidUntil", { date: fmt(d.expiresOn) })}</small>}
                  {d.state === "rejected" && d.note && <small className="reason">{t("docAdminNote", { note: d.note })}</small>}
                </div>
              </div>
            )}
          </div>
          {d.uploaded && ["pending", "approved"].includes(d.state) && (
            <div className="vdocBtns">
              {d.state === "pending" && <button type="button" className="primary small" onClick={() => decide(d.type, "approved")}><CheckCircle size={14} /> {t("sdApprove")}</button>}
              <button type="button" className="outline small danger" onClick={() => { setNoteFor(noteFor === d.type ? null : d.type); setNote(""); }}><XCircle size={14} /> {t("sdSendBack")}</button>
            </div>
          )}
          {noteFor === d.type && (
            <div className="vdocNote">
              <input value={note} maxLength={300} placeholder={t("sdNotePh")} aria-label={t("sdNotePh")} onChange={e => setNote(e.target.value)} />
              <button type="button" className="primary small" disabled={!note.trim()} onClick={() => decide(d.type, "rejected")}>{t("sdConfirmSend")}</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

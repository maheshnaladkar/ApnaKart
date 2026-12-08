import React, { useState } from "react";
import { FileSpreadsheet, Download, Upload } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

const COLUMNS = [["name", true], ["category", true], ["price", true], ["mrp", false], ["stock", false], ["description", false], ["expiry", false], ["cost", false]];

// CSV / Excel bulk import: check the file first (nothing is saved), then import.
export default function BulkUpload({ setMsg, apiError, onImported }) {
  const { t, tr } = useLang();
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [onDuplicate, setOnDuplicate] = useState("skip");
  const [createCategories, setCreateCategories] = useState(false);
  const [report, setReport] = useState(null); // { dryRun, summary, rows }
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [busy, setBusy] = useState(false);

  const stale = () => setReport(r => (r ? { ...r, stale: true } : r));

  async function send(dryRun) {
    if (!file) return;
    setBusy(true);
    const data = new FormData();
    data.append("file", file); data.append("dryRun", String(dryRun));
    data.append("onDuplicate", onDuplicate); data.append("createCategories", String(createCategories));
    try {
      const r = await api.post("/products/bulk", data, { headers: { "Content-Type": "multipart/form-data" } });
      setReport(r.data);
      if (!dryRun) { setMsg(`${t("bulkDone")}: ${r.data.summary.created} ${t("bulkAdded")}, ${r.data.summary.updated} ${t("bulkUpdated")}`); setFile(null); setFileKey(k => k + 1); onImported?.(); }
    } catch (e) { setMsg(apiError(e)); } finally { setBusy(false); }
  }

  async function downloadTemplate() {
    try {
      const r = await api.get("/products/bulk/template", { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a"); a.href = url; a.download = "apnakart-products-template.csv"; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setMsg(apiError(e)); }
  }

  const s = report?.summary;
  const rows = report ? (onlyProblems ? report.rows.filter(r => r.status === "error") : report.rows) : [];
  const importable = s && (s.created + s.updated) > 0;

  return (
    <section className="panel bulk">
      <h2><FileSpreadsheet /> {t("bulkTitle")}</h2>
      <p className="muted">{t("bulkIntro")}</p>

      <div className="bulkCols">
        <b>{t("bulkColumns")}:</b>
        {COLUMNS.map(([c, req]) => <span key={c} className={`catChip ${req ? "req" : ""}`}>{c}{req && ` · ${t("bulkColRequired")}`}</span>)}
      </div>
      <p className="muted small">{t("bulkTplHint")}</p>
      <button type="button" className="outline small" onClick={downloadTemplate}><Download size={14} /> {t("bulkTemplate")}</button>

      <div className="bulkForm">
        <label className="upload"><Upload size={16} /> {file ? file.name : t("bulkChooseFile")}
          <input key={fileKey} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { setFile(e.target.files[0] || null); setReport(null); }} />
        </label>
        <label>{t("bulkDupes")}
          <select value={onDuplicate} onChange={e => { setOnDuplicate(e.target.value); stale(); }}>
            <option value="skip">{t("bulkSkip")}</option>
            <option value="update">{t("bulkUpdate")}</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={createCategories} onChange={e => { setCreateCategories(e.target.checked); stale(); }} /> {t("bulkCreateCats")}</label>
        <div className="inlineBtns">
          <button className="outline" disabled={!file || busy} onClick={() => send(true)}>{busy ? t("bulkImporting") : t("bulkPreview")}</button>
          <button className="primary" disabled={!file || busy || !report?.dryRun || report.stale || !importable} onClick={() => send(false)}>{t("bulkImport")}</button>
        </div>
        {report?.stale && <small className="muted">{t("bulkChangeFile")}</small>}
      </div>

      {report && (
        <div className="bulkReport">
          <h3>{report.dryRun ? t("bulkPreviewTitle") : t("bulkResultTitle")}</h3>
          <div className="bulkSummary">
            <span className="stockTag ok">{s.created} {report.dryRun ? t("bulkWillCreate") : t("bulkAdded")}</span>
            <span className="stockTag ok">{s.updated} {report.dryRun ? t("bulkWillUpdate") : t("bulkUpdated")}</span>
            <span className="stockTag low">{s.skipped} {t("bulkSkipped")}</span>
            <span className={`stockTag ${s.failed ? "out" : "ok"}`}>{s.failed} {t("bulkFailed")}</span>
          </div>
          {s.newCategories?.length > 0 && <small className="muted">{t("bulkNewCats", { list: s.newCategories.join(", ") })}</small>}
          {s.hiddenAwaitingApproval > 0 && <small className="muted">{t("bulkHiddenCats", { n: s.hiddenAwaitingApproval })}</small>}
          {report.dryRun && !importable && <p className="muted">{t("bulkNothing")}</p>}
          {s.failed > 0 && <label className="check"><input type="checkbox" checked={onlyProblems} onChange={e => setOnlyProblems(e.target.checked)} /> {t("bulkOnlyProblems")}</label>}
          <div className="tableWrap">
            <table className="bulkTable">
              <thead><tr><th>{t("bulkRow")}</th><th>{t("bulkProduct")}</th><th>{t("bulkStatus")}</th><th>{t("bulkNote")}</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.row} className={r.status}>
                    <td>{r.row}</td><td>{r.name}</td><td><span className={`rowTag ${r.status}`}>{t("bulk_" + r.status)}</span></td><td>{tr(r.message)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="muted">{t("bulkImages")}</small>
        </div>
      )}
    </section>
  );
}

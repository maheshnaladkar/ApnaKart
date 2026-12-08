import React, { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";

// Shows one uploaded document. The files are private, so the browser fetches them with the login token
// and shows them from a temporary local URL (a plain <img src> could not send the token).
// `reloadKey` changes when a new file is uploaded so the preview refreshes.
export default function DocFile({ path, mime, name, reloadKey }) {
  const { t } = useLang();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true, made = "";
    setUrl(""); setFailed(false);
    api.get(path, { responseType: "blob" })
      .then(r => { if (!alive) return; made = URL.createObjectURL(r.data); setUrl(made); })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [path, reloadKey]);

  if (failed) return <div className="docThumb empty"><FileText size={22} /></div>;
  if (!url) return <div className="docThumb empty"><small>{t("loadingFile")}</small></div>;
  const isPdf = mime === "application/pdf";
  return (
    <a className="docThumb" href={url} target="_blank" rel="noreferrer" title={t("viewFile")}>
      {isPdf ? <span className="pdfBadge"><FileText size={26} /><b>PDF</b></span> : <img src={url} alt={name || ""} />}
      <em>{t("viewFile")}</em>
    </a>
  );
}

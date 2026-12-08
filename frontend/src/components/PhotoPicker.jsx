import React, { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { useLang } from "../i18n";

// Pick up to `max` photos (camera on phones, files on a computer) with small previews. Calls onChange(File[]).
// Files are checked here for type and size so the person finds out straight away; the server checks again.
export default function PhotoPicker({ files, onChange, max = 4, label, setMsg }) {
  const { t } = useLang();
  const ref = useRef(null);
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const made = files.map(f => URL.createObjectURL(f));
    setUrls(made);
    return () => made.forEach(u => URL.revokeObjectURL(u));
  }, [files]);

  function add(e) {
    const picked = [...(e.target.files || [])];
    e.target.value = "";
    const good = [];
    for (const f of picked) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { setMsg?.(t("rtPhotoType")); continue; }
      if (f.size > 5 * 1024 * 1024) { setMsg?.(t("rtPhotoSize")); continue; }
      good.push(f);
    }
    const next = [...files, ...good];
    if (next.length > max) setMsg?.(t("rtPhotoMax", { n: max }));
    onChange(next.slice(0, max));
  }
  return (
    <div className="photoPicker">
      {label && <span className="ppLabel">{label}</span>}
      <div className="ppRow">
        {urls.map((u, i) => (
          <div className="ppThumb" key={u}>
            <img src={u} alt={t("rtPhotoN", { n: i + 1 })} />
            <button type="button" aria-label={t("rtPhotoRemove")} onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={12} /></button>
          </div>
        ))}
        {files.length < max && (
          <button type="button" className="ppAdd" onClick={() => ref.current?.click()}><Camera size={20} /><small>{t("rtAddPhoto")}</small></button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={add} />
      <small className="muted">{t("rtPhotoHint", { n: max })}</small>
    </div>
  );
}

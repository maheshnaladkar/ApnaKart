import React from "react";
import DocFile from "./DocFile";

// The photos of one stage of a return (customer's photos, the partner's check, the partner's handover). The files are private,
// so each one is fetched with the login token (see DocFile).
export default function ProofGallery({ id, stage, photos, title }) {
  if (!photos?.length) return null;
  return (
    <div className="proofGallery">
      {title && <b>{title}</b>}
      <div className="pgRow">
        {photos.map(p => <DocFile key={p.file} path={`/returns/${id}/photo/${stage}/${p.file}`} mime="image/jpeg" name={title} />)}
      </div>
    </div>
  );
}

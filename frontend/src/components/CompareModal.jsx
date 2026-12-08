import React, { useEffect, useState } from "react";
import { Package, Store, Zap } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import { Modal, RatingChip } from "./Reviews";
import { pname } from "../productName";
import { fmtNum } from "../units";

// "Compare prices": the same product (same size) in every shop that sells it, cheapest first.
// `onAdd(product)` adds the chosen shop's listing to the cart.
export default function CompareModal({ productId, onClose, onAdd, inCartQty, imageUrl, setMsg, apiError }) {
  const { t, lang } = useLang();
  const [data, setData] = useState(null);
  useEffect(() => {
    api.get(`/products/${productId}/compare`).then(r => setData(r.data)).catch(e => { setMsg(apiError(e)); onClose(); });
  }, [productId]);

  const p = data?.product, s = data?.summary;
  const title = p ? `${t("compareTitle")} · ${pname(p, lang)}${p.unit && !p.soldByWeight ? ` (${p.unit})` : ""}` : t("compareTitle");
  const perUnit = p?.soldByWeight ? ` / ${p.unit}` : "";
  // An offer as the cart expects a product
  const asProduct = o => ({ _id: o.productId, name: p.name, nameI18n: p.nameI18n, unit: o.unit, soldByWeight: o.soldByWeight, weightStep: o.weightStep, price: o.price, mrp: o.mrp, image: o.image || p.image, stock: o.stock, category: o.category, vendor: { _id: o.shopId, shopName: o.shopName }, flash: o.flashEndsAt ? { endsAt: o.flashEndsAt } : null });

  return (
    <Modal title={title} onClose={onClose}>
      {!data ? <p className="muted">…</p> : (
        <>
          {s.shops < 2 ? <p className="muted">{t("compareOnlyOne")}</p>
            : s.cheapestPrice === null ? <p className="muted">{t("compareAllOut")}</p>
            : s.maxSaving > 0 ? <p className="cmpSummary">💡 {t("compareSummary", { shop: data.offers.find(o => o.shopId === s.cheapestShopId)?.shopName, price: fmtNum(s.cheapestPrice), save: fmtNum(s.maxSaving) })}</p>
            : <p className="muted">{t("compareSamePrice")}</p>}
          <ul className="cmpList">
            {data.offers.map(o => {
              const mine = o.productId === data.yourOfferId;
              const qty = inCartQty(o.productId);
              return (
                <li key={o.productId} className={`cmpRow ${o.cheapest ? "best" : ""} ${o.inStock ? "" : "out"}`}>
                  <div className="cmpShop">
                    <b><Store size={13} /> {o.shopName || t("localVendor")}</b>
                    <span className="cmpTags">
                      {o.cheapest && <span className="cmpTag best">✓ {t("compareCheapest")}</span>}
                      {mine && <span className="cmpTag">{t("compareThisOne")}</span>}
                      {o.openNow !== null && <span className={`openPill ${o.openNow ? "open" : "closed"}`}>{o.openNow ? t("shopOpenNow") : t("shopClosedNow")}</span>}
                      <RatingChip avg={o.ratingAvg} count={o.ratingCount} />
                    </span>
                    <small className={o.inStock ? (o.lowStock ? "cmpLow" : "cmpStock") : "cmpNone"}>
                      {o.inStock ? (o.lowStock ? t("onlyLeft", { n: fmtNum(o.stock) }) : `${t("inStockLabel")}: ${fmtNum(o.stock)}${o.soldByWeight ? ` ${o.unit}` : ""}`) : t("outOfStock")}
                    </small>
                  </div>
                  <div className="cmpPrice">
                    <b>₹{fmtNum(o.price)}<small>{perUnit}</small></b>
                    {o.regularPrice ? <s>₹{fmtNum(o.regularPrice)}</s> : o.mrp > o.price ? <s>₹{fmtNum(o.mrp)}</s> : null}
                    {o.flashEndsAt && <small className="cmpFlash"><Zap size={10} /> {t("flashShort")}</small>}
                    {o.inStock && o.moreThanCheapest > 0 && <small className="cmpMore">+₹{fmtNum(o.moreThanCheapest)}</small>}
                  </div>
                  <button type="button" className="qcAdd cmpAdd" disabled={!o.inStock} onClick={() => { onAdd(asProduct(o)); }}>{qty > 0 ? `${t("inCart")} (${fmtNum(qty)})` : t("addShort")}</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}

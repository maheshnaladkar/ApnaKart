import React, { useEffect, useState } from "react";
import { Calculator, Pencil, AlertTriangle, TrendingUp } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import DataTable, { Badge } from "./DataTable";
import { pname } from "../productName";
import { LOW_MARGIN_PCT, unitProfit, priceForMargin, priceForMarkup, batchProfit } from "../profit";

// Profit & Margin Calculator for vendors.
//   <ProfitPreview>  live figures under the price field of the product form
//   <ProfitReport>   the "Profit & margin" tab: cost, selling price, profit and margin for every item,
//                    the estimated profit on what was sold, and a quick calculator.
// The cost price is private to the vendor: the server never sends it to customers or other shops.

const TONE = { good: "ok", low: "warn", loss: "bad", break_even: "warn", unknown: "muted" };
const LABEL = { good: "pmStGood", low: "pmStLow", loss: "pmStLoss", break_even: "pmStBreak", unknown: "pmStUnknown" };
const pct = v => (v === null || v === undefined ? "–" : `${v}%`);

export function ProfitBadge({ status, children }) {
  const { t } = useLang();
  return <Badge tone={TONE[status] || "muted"}>{children ?? t(LABEL[status] || "pmStUnknown")}</Badge>;
}

// ---------- live preview in the product form ----------
export function ProfitPreview({ price, cost, onUsePrice }) {
  const { t } = useLang();
  const [target, setTarget] = useState("");
  const u = unitProfit(price, cost);
  const suggest = priceForMargin(cost, target);
  const message = { loss: t("pmLoss", { n: Math.abs(u.profit ?? 0) }), break_even: t("pmBreakEven"), low: t("pmLow", { n: LOW_MARGIN_PCT }), good: t("pmGood", { n: u.profit }) }[u.status];
  return (
    <div className={`pmBox ${u.status}`}>
      <b><Calculator size={15} /> {t("pmPreviewTitle")}</b>
      {!u.hasCost ? <small className="muted">{t("pmUnknown")}</small> : (
        <>
          <div className="pmNums">
            <div><small>{t("pmProfitUnit")}</small><strong className={u.profit < 0 ? "pmNeg" : ""}>₹{u.profit}</strong></div>
            <div><small>{t("pmMargin")}</small><strong>{pct(u.marginPct)}</strong></div>
            <div><small>{t("pmMarkup")}</small><strong>{pct(u.markupPct)}</strong></div>
          </div>
          <small className="pmMsg">{message}</small>
        </>
      )}
      {cost !== "" && onUsePrice && (
        <div className="pmSuggest">
          <label>{t("pmTarget")}<input type="number" min="0" max="94" step="0.5" value={target} onChange={e => setTarget(e.target.value)} /></label>
          {suggest !== null && target !== "" && <button type="button" className="outline small" onClick={() => onUsePrice(suggest)}>{t("pmUseMargin", { price: suggest, pct: target })}</button>}
        </div>
      )}
      <small className="muted">{t("pmMarginHelp")}</small>
    </div>
  );
}

// ---------- cost cell with its own save button ----------
function CostCell({ item, onSave }) {
  const { t } = useLang();
  const saved = item.cost === null || item.cost === undefined ? "" : String(item.cost);
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [saved]);
  if (item.removed) return <>{item.hasCost ? `₹${item.cost}` : "–"}</>;
  return (
    <div className="stockEdit">
      <input type="number" min="0" step="0.01" placeholder={t("pmNoCost")} aria-label={t("pmCost")} value={draft} onChange={e => setDraft(e.target.value)} />
      <button type="button" className="outline small" disabled={draft === saved} onClick={() => onSave(item, draft)}>{t("pmSetCost")}</button>
    </div>
  );
}

// ---------- quick calculator ----------
function QuickCalculator() {
  const { t } = useLang();
  const [f, setF] = useState({ cost: "", price: "", qty: "1", margin: "", markup: "" });
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));
  const u = unitProfit(f.price, f.cost);
  const all = batchProfit(f.price, f.cost, f.qty === "" ? 1 : f.qty);
  const wanted = f.margin !== "" ? priceForMargin(f.cost, f.margin) : f.markup !== "" ? priceForMarkup(f.cost, f.markup) : null;
  const wantedFigures = wanted !== null ? unitProfit(wanted, f.cost) : null;
  return (
    <div className="pmQuick">
      <h3><Calculator size={17} /> {t("pmQuickTitle")}</h3>
      <div className="pmQuickGrid">
        <section>
          <b>{t("pmQuickFromPrice")}</b>
          <div className="twoFields">
            <label>{t("pmCost")}<input type="number" min="0" step="0.01" value={f.cost} onChange={set("cost")} /></label>
            <label>{t("pmSelling")}<input type="number" min="0" step="0.01" value={f.price} onChange={set("price")} /></label>
          </div>
          <label>{t("pmQty")}<input type="number" min="0" step="any" value={f.qty} onChange={set("qty")} /></label>
          {all && u.hasCost ? (
            <div className={`pmBox ${u.status}`}>
              <div className="pmNums four">
                <div><small>{t("pmTotalCost")}</small><strong>₹{all.totalCost}</strong></div>
                <div><small>{t("pmTotalSales")}</small><strong>₹{all.revenue}</strong></div>
                <div><small>{t("pmTotalProfit")}</small><strong className={all.profit < 0 ? "pmNeg" : "pmPos"}>₹{all.profit}</strong></div>
                <div><small>{t("pmMargin")} · {t("pmMarkup")}</small><strong>{pct(u.marginPct)} · {pct(u.markupPct)}</strong></div>
              </div>
              <ProfitBadge status={u.status} />
            </div>
          ) : <small className="muted">{t("pmNeedInput")}</small>}
        </section>
        <section>
          <b>{t("pmQuickFindPrice")}</b>
          <label>{t("pmCost")}<input type="number" min="0" step="0.01" value={f.cost} onChange={set("cost")} /></label>
          <div className="twoFields">
            <label>{t("pmWantMargin")}<input type="number" min="0" max="94" step="0.5" value={f.margin} onChange={e => setF(x => ({ ...x, margin: e.target.value, markup: "" }))} /></label>
            <label>{t("pmWantMarkup")}<input type="number" min="0" step="0.5" value={f.markup} onChange={e => setF(x => ({ ...x, markup: e.target.value, margin: "" }))} /></label>
          </div>
          {wanted !== null && wantedFigures?.hasCost ? (
            <div className="pmBox good">
              <strong className="pmBig">{t("pmSuggested", { price: wanted })}</strong>
              <small>{t("pmSuggestedNote", { margin: wantedFigures.marginPct ?? "–", markup: wantedFigures.markupPct ?? "–" })}</small>
            </div>
          ) : <small className="muted">{t("pmNeedInput")}</small>}
          <small className="muted">{t("pmMarginHelp")}</small>
        </section>
      </div>
    </div>
  );
}

// ---------- the Profit & margin tab ----------
export default function ProfitReport({ setMsg, apiError, onEdit }) {
  const { t, lang } = useLang();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);

  async function load(d = days) {
    try { setData((await api.get("/vendor/profit", { params: { days: d } })).data); }
    catch (e) { setMsg?.(apiError?.(e)); }
  }
  useEffect(() => { load(days); }, [days]);

  async function saveCost(item, value) {
    try { await api.patch(`/products/${item.id}`, { costPrice: value }); setMsg?.(t("pmCostSaved")); await load(); }
    catch (e) { setMsg?.(apiError?.(e)); }
  }

  const tot = data?.totals;
  const warns = tot ? [
    tot.itemsWithoutCost > 0 && ["info", t("pmWarnNoCost", { n: tot.itemsWithoutCost })],
    tot.lossItems > 0 && ["bad", t("pmWarnLoss", { n: tot.lossItems })],
    tot.lowMarginItems > 0 && ["warn", t("pmWarnLow", { n: tot.lowMarginItems, pct: LOW_MARGIN_PCT })],
    tot.flashBelowCost > 0 && ["bad", t("pmWarnFlash", { n: tot.flashBelowCost })]
  ].filter(Boolean) : [];

  return (
    <section className="panel pmPanel">
      <div className="pmHead">
        <div>
          <h2><TrendingUp /> {t("pmTitle")}</h2>
          <small className="muted">{t("pmIntro")}</small>
        </div>
        <label className="pmPeriod">{t("pmPeriod")}
          <select value={days} onChange={e => setDays(Number(e.target.value))}>{[7, 30, 90].map(d => <option key={d} value={d}>{t("pmDays", { n: d })}</option>)}</select>
        </label>
      </div>

      {!data ? <p className="muted">{t("dashLoading")}</p> : (
        <>
          <div className="pmCards">
            <div className="pmCard hero"><small>{t("pmEstProfit")}</small><strong className={tot.estProfit < 0 ? "pmNeg" : ""}>₹{tot.estProfit}</strong><small>{t("pmDays", { n: days })}</small></div>
            <div className="pmCard"><small>{t("pmRevenue")}</small><strong>₹{tot.revenue}</strong><small>{t("pmUnits", { n: tot.unitsSold })}</small></div>
            <div className="pmCard"><small>{t("pmAvgMargin")}</small><strong>{pct(tot.marginPct)}</strong></div>
            <div className="pmCard"><small>{t("pmItemsSold")}</small><strong>{tot.itemsSold}</strong></div>
          </div>
          <small className="muted">{t("pmEstNote")}</small>
          {warns.map(([tone, text], i) => <p key={i} className={`pmWarn ${tone}`}><AlertTriangle size={14} /> {text}</p>)}

          <DataTable rows={data.items} rowKey="id" empty={t("pmEmpty")} searchPlaceholder={t("pmSearch")} historyScope="profit"
            searchText={i => [i.name, i.nameI18n?.en, i.nameI18n?.mr, i.nameI18n?.hi, i.category, i.unit].join(" ")}
            rowClass={i => (i.status === "loss" ? "pmLossRow" : i.removed ? "dim" : "")}
            filters={[{ key: "st", label: t("pmFilterStatus"), get: i => i.status, options: Object.entries(LABEL).map(([k, v]) => [k, t(v)]) }]}
            columns={[
              { key: "name", label: t("pmColItem"), sort: i => pname(i, lang).toLowerCase(), render: i => (
                <div><b>{pname(i, lang)}{i.unit && <span className="unitTag"> · {i.unit}</span>}</b>
                  {i.removed && <small className="muted">{t("pmRemoved")}</small>}
                  {i.flashBelowCost && <small className="pmNeg">{t("pmFlashLow")}</small>}</div>) },
              { key: "cost", label: t("pmColCost"), sort: i => i.cost ?? -1, render: i => <CostCell item={i} onSave={saveCost} /> },
              { key: "price", label: t("pmColPrice"), sort: i => i.price, render: i => `₹${i.price}${i.soldByWeight ? ` / ${i.unit}` : ""}` },
              { key: "profit", label: t("pmColProfit"), sort: i => i.profit ?? -1e9, render: i => (i.hasCost ? <span className={i.profit < 0 ? "pmNeg" : ""}>₹{i.profit}</span> : "–") },
              { key: "margin", label: t("pmColMargin"), sort: i => i.marginPct ?? -1e9, render: i => (i.hasCost ? <ProfitBadge status={i.status}>{i.marginPct !== null ? `${i.marginPct}%` : t(LABEL[i.status])}</ProfitBadge> : <ProfitBadge status="unknown" />) },
              { key: "sold", label: t("pmColSold"), sort: i => i.unitsSold, render: i => (i.unitsSold > 0 ? <div>{i.unitsSold}<small>₹{i.revenue}</small></div> : "–") },
              { key: "est", label: t("pmColEst"), sort: i => i.estProfit ?? -1e9, render: i => (i.unitsSold === 0 ? "–" : i.estProfit === null ? <small className="muted">{t("pmNoCost")}</small> : <b className={i.estProfit < 0 ? "pmNeg" : "pmPos"}>₹{i.estProfit}</b>) },
              { key: "act", label: t("shColActions"), sort: false, render: i => (i.removed ? null : <button type="button" className="outline small" onClick={() => onEdit?.(i.id)}><Pencil size={13} /> {t("pmEdit")}</button>) }
            ]} />
        </>
      )}
      <QuickCalculator />
    </section>
  );
}

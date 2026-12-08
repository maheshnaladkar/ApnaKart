import React, { useMemo, useState } from "react";
import HistoryInput from "./HistoryInput";
import { Search, SlidersHorizontal, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useLang } from "../i18n";

// Coloured pill used in table cells. tone: ok | warn | bad | info | muted | flash
export function Badge({ tone = "muted", children }) {
  return <span className={`dtBadge ${tone}`}>{children}</span>;
}

// Admin-style data table: Filters button + search box on top, sortable columns, pager and a
// "Show from X to Y in N records" footer.
// columns: [{ key, label, render?(row), sort?(row) -> comparable, className }]
// filters: [{ key, label, options: [[value, label], ...], get(row) -> value }]
// searchText(row) -> string that the search box looks in.
export default function DataTable({ columns, rows, rowKey = "_id", filters = [], defaultFilters = {}, searchText, searchPlaceholder, historyScope = "all", pageSize = 10, empty, error, loading, toolbar, rowClass }) {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(Object.keys(defaultFilters).length > 0);
  const [fv, setFv] = useState(defaultFilters);
  const [sort, setSort] = useState(null); // { key, dir }
  const [page, setPage] = useState(1);

  const active = filters.filter(f => fv[f.key] && fv[f.key] !== "all").length;
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter(r => {
      if (needle && searchText && !String(searchText(r) || "").toLowerCase().includes(needle)) return false;
      return filters.every(f => !fv[f.key] || fv[f.key] === "all" || String(f.get(r)) === fv[f.key]);
    });
    if (sort) {
      const col = columns.find(c => c.key === sort.key);
      const val = r => (col?.sort ? col.sort(r) : r[sort.key]);
      out = [...out].sort((a, b) => {
        const x = val(a), y = val(b);
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
        return sort.dir === "asc" ? c : -c;
      });
    }
    return out;
  }, [rows, q, fv, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages);
  const from = filtered.length ? (cur - 1) * pageSize + 1 : 0;
  const to = Math.min(cur * pageSize, filtered.length);
  const shown = filtered.slice(from ? from - 1 : 0, to);

  const toggleSort = c => {
    if (!c.sort && c.sort !== undefined) return;
    setSort(s => (s?.key !== c.key ? { key: c.key, dir: "asc" } : s.dir === "asc" ? { key: c.key, dir: "desc" } : null));
  };

  return (
    <div className="dt">
      <div className="dtBar">
        {filters.length > 0 && (
          <button type="button" className={`outline small dtFilterBtn ${open ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(o => !o)}>
            <SlidersHorizontal size={14} /> {t("shFilters")}{active > 0 && <span className="dtCount">{active}</span>}
          </button>
        )}
        {toolbar}
        {searchText && (
          <div className="searchBox sgWrap dtSearch"><Search size={16} />
            <HistoryInput scope={`table-${historyScope}`} value={q} onChange={v => { setQ(v); setPage(1); }} placeholder={searchPlaceholder || t("shSearch")} ariaLabel={t("shSearch")} />
          </div>
        )}
      </div>
      {open && filters.length > 0 && (
        <div className="dtFilters">
          {filters.map(f => (
            <label key={f.key}>{f.label}
              <select value={fv[f.key] || "all"} onChange={e => { setFv({ ...fv, [f.key]: e.target.value }); setPage(1); }}>
                <option value="all">{t("shAll")}</option>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          {active > 0 && <button type="button" className="outline small" onClick={() => { setFv({}); setPage(1); }}>{t("shClear")}</button>}
        </div>
      )}
      <div className="dtWrap">
        <table>
          <thead>
            <tr>
              {columns.map(c => {
                const sortable = c.sort !== false && c.label;
                const on = sort?.key === c.key;
                return (
                  <th key={c.key} className={c.className} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {sortable
                      ? <button type="button" className="dtSort" onClick={() => toggleSort(c)}>{c.label}{on ? (sort.dir === "asc" ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : null}</button>
                      : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0
              ? <tr><td className="dtEmpty" colSpan={columns.length}>{error ? <span className="dtError">{error}</span> : loading ? "Loading…" : (empty || t("shNoRecords"))}</td></tr>
              : shown.map(r => (
                <tr key={r[rowKey]} className={rowClass ? rowClass(r) : ""}>
                  {columns.map(c => <td key={c.key} data-label={c.label} className={c.className}>{c.render ? c.render(r) : r[c.key]}</td>)}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="dtFoot">
        <span>{t("shShowRange", { a: from, b: to, n: filtered.length })}</span>
        {pages > 1 && (
          <div className="dtPager">
            <button type="button" className="outline small" disabled={cur <= 1} aria-label={t("shPrev")} onClick={() => setPage(cur - 1)}><ChevronLeft size={14} /></button>
            <span>{cur} / {pages}</span>
            <button type="button" className="outline small" disabled={cur >= pages} aria-label={t("shNext")} onClick={() => setPage(cur + 1)}><ChevronRight size={14} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

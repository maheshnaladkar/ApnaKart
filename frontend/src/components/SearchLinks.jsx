import React from "react";
import { useLang } from "../i18n";
import { useFooterData } from "../footerData";
import { useTrending } from "../trending";

// Footer directory of quick searches. Tapping a term asks the shop to search for it.
export default function SearchLinks({ onPick, onPickCity }) {
  const { t } = useLang();
  const live = useTrending();
  const { categories, cities, sections: configured, liveTrending } = useFooterData();
  // Built-in labels (slXxx keys) are translated; anything the admin typed is shown as typed.
  const text = x => (/^sl[A-Z]/.test(x) ? t(x) : x);
  // When enabled by the admin, once customers have searched, "Trending Searches" shows what they really search for
  // (always has results); until then the admin's list is shown.
  const sections = liveTrending && live.length >= 3
    ? configured.map(sec => sec.id === "trending" ? { ...sec, rows: [{ label: "slTrendingNow", terms: live }] } : sec)
    : configured;
  return (
    <nav className="seoLinks" aria-label={t("slTrendingTitle")}>
      {categories.length > 0 && <section className="slSection">
        <h2>{t("slCategories")}</h2>
        <ul className="slGrid">
          {categories.map(c => <li key={c}><button type="button" title={t("slSearchFor", { term: c })} onClick={() => onPick(c)}>{c}</button></li>)}
        </ul>
      </section>}
      {sections.map(sec => (
        <section key={sec.id} className="slSection">
          <h2>{text(sec.title)}</h2>
          {sec.rows.map((row, ri) => (
            <div key={ri} className="slRow">
              {row.label && <><b className="slLabel">{text(row.label)}</b>
              <span className="slColon">:</span></>}
              <ul className="slTerms">
                {row.terms.map(term => (
                  <li key={term}>
                    <button type="button" title={t("slSearchFor", { term })} onClick={() => onPick(term)}>{term}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      {cities.length > 0 && <section className="slSection">
        <h2>{t("slCitiesTitle")}</h2>
        <ul className="slTerms slCities">
          {cities.map(c => <li key={c}><button type="button" title={t("slShopsIn", { area: c })} onClick={() => (onPickCity || onPick)(c)}>{c}</button></li>)}
        </ul>
      </section>}
    </nav>
  );
}

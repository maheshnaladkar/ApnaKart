import React, { useEffect, useState } from "react";
import { Instagram, Twitter, Facebook, Linkedin, Apple, X } from "lucide-react";
import { useLang } from "../i18n";
import { useSiteFooter } from "../siteFooterData";

const SOCIAL_ICON = { instagram: Instagram, x: Twitter, facebook: Facebook, linkedin: Linkedin };
const SOCIAL_LABEL = { instagram: "Instagram", x: "X", facebook: "Facebook", linkedin: "LinkedIn" };

function PlayIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.6 1.8 13.2 12 3.6 22.2c-.4-.3-.6-.8-.6-1.4V3.2c0-.6.2-1.1.6-1.4Z" fill="#00a0ff" />
      <path d="m16.4 8.8-3.2 3.2L3.6 1.8c.5-.3 1.1-.3 1.8.1l11 6.9Z" fill="#00e676" />
      <path d="m16.4 15.2-11 6.9c-.7.4-1.3.4-1.8.1l9.6-10.2 3.2 3.2Z" fill="#ff3d00" />
      <path d="m20.6 10.6-4.2-1.8-3.2 3.2 3.2 3.2 4.2-1.8c1.1-.6 1.1-2.1 0-2.8Z" fill="#ffd600" />
    </svg>
  );
}

// Site footer: brand + socials, link columns, app download buttons. Content comes from Admin > Footer links (built-in defaults until edited).
export default function SiteFooter({ user, onHome, onJoin }) {
  const { t } = useLang();
  const [card, setCard] = useState(null); // link whose info card is open
  const site = useSiteFooter();
  const text = x => (/^ft_[A-Za-z]+$/.test(x) ? t(x) : x); // built-in labels are translated, typed ones shown as typed

  useEffect(() => {
    if (!card) return undefined;
    const onKey = e => { if (e.key === "Escape") setCard(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [card]);

  const fire = name => window.dispatchEvent(new CustomEvent(name));
  function open(link) {
    if (link.type === "home") onHome();
    else if (link.type === "support") fire("apnakart:help");
    else setCard(link);
  }
  const joinRole = l => (l.type === "join_vendor" ? "vendor" : l.type === "join_delivery" ? "delivery" : null);
  const body = l => l.body || t(l.type === "join_vendor" ? "ftBodySell" : l.type === "join_delivery" ? "ftBodyDeliver" : "ftBodySoon");
  const year = new Date().getFullYear();

  const store = (url, icon, label, key) => url
    ? <a className="ftStore" href={url} target="_blank" rel="noopener noreferrer">{icon}<span>{label}</span></a>
    : <button type="button" className="ftStore" onClick={() => fire("apnakart:install")}>{icon}<span>{label}</span></button>;

  return (
    <footer className="siteFooter">
      <div className="ftInner">
        <div className="ftBrand">
          <img className="ftLogo" src="/logo.svg" alt="ApnaKart" />
          <div className="ftSocial" aria-label={t("ftSocial")}>
            {site.social.filter(s => s.url && SOCIAL_ICON[s.id]).map(s => {
              const Icon = SOCIAL_ICON[s.id];
              return <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[s.id]} title={SOCIAL_LABEL[s.id]}><Icon size={22} /></a>;
            })}
          </div>
          <p className="ftCopy">© {year} {site.company || "ApnaKart"}. {t("ftRights")}<br />{t("brandSub")}</p>
          {site.fssai && <p className="ftCopy">{t("ftFssai")} : {site.fssai}</p>}
        </div>

        {site.columns.map((col, i) => (
          <ul className="ftCol" key={i}>
            {col.links.map(l => (
              <li key={l.id}>
                {l.type === "url" && l.url
                  ? <a href={l.url} target={/^https?:/i.test(l.url) ? "_blank" : undefined} rel="noopener noreferrer">{text(l.label)}</a>
                  : <button type="button" onClick={() => open(l)}>{text(l.label)}</button>}
              </li>
            ))}
          </ul>
        ))}

        <div className="ftApp">
          <b>{t("ftDownload")}</b>
          {store(site.playUrl, <PlayIcon />, t("ftPlay"))}
          {store(site.appUrl, <Apple size={20} />, t("ftApple"))}
        </div>
      </div>

      {card && (
        <div className="ftOverlay" onClick={() => setCard(null)}>
          <div className="ftCard" role="dialog" aria-modal="true" aria-labelledby="ftCardTitle" onClick={e => e.stopPropagation()}>
            <button type="button" className="helpX ftX" onClick={() => setCard(null)} aria-label={t("ftClose")}><X size={18} /></button>
            <h3 id="ftCardTitle">{text(card.label)}</h3>
            <p style={{ whiteSpace: "pre-line" }}>{body(card)}</p>
            <div className="ftCardBtns">
              {joinRole(card) && !user && <button type="button" className="primary" onClick={() => { setCard(null); onJoin(joinRole(card)); }}>{t("ftCreateAccount")}</button>}
              <button type="button" className="outline" onClick={() => { setCard(null); fire("apnakart:help"); }}>{t("ftContactSupport")}</button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}

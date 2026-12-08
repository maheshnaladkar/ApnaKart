import React, { useEffect, useState } from "react";
import { ChevronDown, Menu, X, Home, Search } from "lucide-react";
import { useLang } from "../i18n";

// Shared layout for the Admin and Vendor dashboards: dark sidebar with collapsible groups,
// breadcrumb and a content area.
// groups: [{ id, label, items: [{ id, label, icon: Icon, badge? }] }]
export default function DashShell({ title, icon: TitleIcon, groups, active, onSelect, children, theme = "", searchable = false, bottomIds = [], footer = null }) {
  const { t } = useLang();
  const [closed, setClosed] = useState({});
  const [drawer, setDrawer] = useState(false);
  const [find, setFind] = useState("");
  const all = groups.flatMap(g => g.items);
  const hits = find.trim() ? all.filter(i => String(i.label).toLowerCase().includes(find.trim().toLowerCase())) : [];
  const group = groups.find(g => g.items.some(i => i.id === active));
  const item = group?.items.find(i => i.id === active);

  // Keep the group of the active page open (e.g. after an overview card jumps to another page)
  useEffect(() => { if (group) setClosed(c => (c[group.id] ? { ...c, [group.id]: false } : c)); }, [active]);

  const pick = id => { onSelect(id); setDrawer(false); };

  return (
    <div className={`shell ${theme} ${drawer ? "drawerOpen" : ""}`}>
      <button type="button" className="shellToggle" aria-expanded={drawer} onClick={() => setDrawer(d => !d)}>
        {drawer ? <X size={18} /> : <Menu size={18} />} {t("shMenu")} · {item?.label}
      </button>
      <aside className="shellSide" aria-label={title}>
        <div className="shellTitle">{TitleIcon && <TitleIcon size={18} />} {title}</div>
        <nav>
          {groups.map(g => {
            const isClosed = closed[g.id];
            const groupBadge = g.items.reduce((n, i) => n + (Number(i.badge) || 0), 0);
            return (
              <div className="navGroup" key={g.id}>
                <button type="button" className="navHead" aria-expanded={!isClosed} onClick={() => setClosed(c => ({ ...c, [g.id]: !c[g.id] }))}>
                  <span>{g.label}</span>
                  {isClosed && groupBadge > 0 && <em className="navBadge">{groupBadge}</em>}
                  <ChevronDown size={14} className={isClosed ? "rot" : ""} />
                </button>
                {!isClosed && g.items.map(i => {
                  const Icon = i.icon;
                  return (
                    <button type="button" key={i.id} className={`navItem ${active === i.id ? "active" : ""}`} aria-current={active === i.id ? "page" : undefined} onClick={() => pick(i.id)}>
                      {Icon && <Icon size={16} />}<span>{i.label}</span>
                      {i.badge ? <em className="navBadge">{i.badge}</em> : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
        {footer && <div className="shellFoot">{footer}</div>}
      </aside>
      <section className="shellMain">
        {searchable && (
          <div className="shellTop">
            <div className="searchBox shellFind"><Search size={16} />
              <input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder={t("vxSearchPages")} aria-label={t("vxSearchPages")} />
              {find.trim() && (
                <ul className="findList">
                  {hits.length === 0 ? <li className="muted">{t("vxNoMatch")}</li> : hits.map(i => <li key={i.id}><button type="button" onClick={() => { pick(i.id); setFind(""); }}>{i.label}</button></li>)}
                </ul>
              )}
            </div>
          </div>
        )}
        <div className="crumbs" aria-label="Breadcrumb">
          <Home size={14} /> <span>{title}</span>
          {group && <><i>/</i><span>{group.label}</span></>}
          {item && <><i>/</i><b>{item.label}</b></>}
        </div>
        <div className="shellBody">{children}</div>
      </section>
      {bottomIds.length > 0 && (
        <nav className="bottomNav" aria-label={title}>
          {bottomIds.map(id => { const i = all.find(x => x.id === id); if (!i) return null; const Icon = i.icon; return (
            <button type="button" key={id} className={active === id ? "active" : ""} onClick={() => pick(id)}>
              {Icon && <Icon size={20} />}<span>{i.label}</span>{i.badge ? <em className="navBadge">{i.badge}</em> : null}
            </button>); })}
        </nav>
      )}
    </div>
  );
}

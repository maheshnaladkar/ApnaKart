import React, { useEffect, useMemo, useState } from "react";
import { ShieldCheck, CheckCircle, Users, Store, Package, Tags, ClipboardList, LayoutDashboard, Ticket, Trash2, Truck, History, Star, UserCheck, FileText, LayoutList, PanelBottom, Megaphone, RotateCcw, MessageCircle, Layers, AlertTriangle, Percent, ShieldAlert } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import OrderList from "./OrderList";
import BatchAssign from "./BatchAssign";
import ProductCatalog from "./ProductCatalog";
import CouponManager from "./CouponManager";
import DeliverySettings from "./DeliverySettings";
import LoyaltySettings from "./LoyaltySettings";
import FooterSettings from "./FooterSettings";
import SiteFooterSettings from "./SiteFooterSettings";
import AdminAds from "./AdminAds";
import AdminPartners from "./AdminPartners";
import DeliveryHistory from "./DeliveryHistory";
import DashShell from "./DashShell";
import ReturnsPanel from "./ReturnsPanel";
import IssuesPanel from "./IssuesPanel";
import BatchManager from "./BatchManager";
import ChatPanel from "./ChatPanel";
import useChatUnread from "../useChatUnread";
import AdminShopDocs from "./AdminShopDocs";
import SubcategoryManager from "./SubcategoryManager";
import AdminCommission from "./AdminCommission";
import FraudPanel from "./FraudPanel";
import DataTable, { Badge } from "./DataTable";

const STATUSES = ["placed", "accepted", "packed", "out_for_delivery", "delivered", "cancelled"];

// Full admin panel: one tab per area of the marketplace.
export default function AdminArea({ summary, pending, orders, onApprove, onStatus, onAssign, onRefundDecision, onReload, imageUrl, setMsg, apiError }) {
  const { t, tr, locale } = useLang();
  const [tab, setTab] = useState("overview");
  const [chatUnread, setChatUnread] = useChatUnread(tab);
  const [vendors, setVendors] = useState([]);
  const [docsFor, setDocsFor] = useState(null); // vendor whose shop documents are being reviewed
  const [users, setUsers] = useState([]);
  const [cats, setCats] = useState([]);
  const [partners, setPartners] = useState([]);
  const [roleFilter, setRoleFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [listErr, setListErr] = useState("");
  const [listLoading, setListLoading] = useState(false);
  // Returns that need Admin: a pickup that failed, or a returned item waiting for its refund
  const [retTodo, setRetTodo] = useState(0);
  const loadRetTodo = () => api.get("/returns/mine").then(r => setRetTodo(r.data.returns.filter(x => x.status === "pickup_failed" || (x.status === "returned" && x.refund?.status !== "refunded")).length)).catch(() => {});
  useEffect(() => { loadRetTodo(); }, [orders, tab]);
  const [issueTodo, setIssueTodo] = useState(0);
  const loadIssueTodo = () => api.get("/issues/mine").then(r => setIssueTodo(r.data.issues.filter(x => x.can.respond).length)).catch(() => {});
  useEffect(() => { loadIssueTodo(); }, [orders, tab]);

  async function loadTab(which) {
    setListErr(""); setListLoading(true);
    try {
      if (which === "vendors") setVendors((await api.get("/admin/vendors")).data.vendors);
      if (which === "users") setUsers((await api.get("/admin/users")).data.users);
      if (which === "orders") setPartners((await api.get("/admin/delivery-partners")).data.partners);
      if (which === "categories") setCats((await api.get("/admin/categories")).data.categories);
    } catch (e) { const m = apiError(e); setListErr(m); setMsg(m); console.error("Admin list failed:", which, e); }
    finally { setListLoading(false); }
  }
  useEffect(() => { loadTab(tab); }, [tab, pending.length]);
  // Refresh partner workload whenever orders change (after assigning, accepting, etc.)
  useEffect(() => { if (tab === "orders") loadTab("orders"); }, [orders]);

  const fmtDate = d => new Date(d).toLocaleDateString(locale);
  const isPending = u => ["vendor", "delivery"].includes(u.role) && !u.isApproved;
  const filteredUsers = useMemo(() => users.filter(u => (roleFilter === "all" || (roleFilter === "pending" ? isPending(u) : u.role === roleFilter))), [users, roleFilter]);
  // Clicking an overview card opens the matching list
  const openUsers = filter => { setRoleFilter(filter); setTab("users"); };
  const openTab = id => setTab(id);

  const groups = [
    { id: "main", label: t("shGrpMain"), items: [
      { id: "overview", label: t("adminTabOverview"), icon: LayoutDashboard, badge: pending.length || null },
      { id: "orders", label: t("adminTabOrders"), icon: ClipboardList },
      { id: "returns", label: t("rtTab"), icon: RotateCcw, badge: retTodo || null },
      { id: "issues", label: t("isTab"), icon: AlertTriangle, badge: issueTodo || null },
      { id: "fraud", label: t("adminTabFraud"), icon: ShieldAlert, badge: summary?.fraudOpen || null },
      { id: "chat", label: t("chatNav"), icon: MessageCircle, badge: chatUnread || null },
      { id: "history", label: t("deliveryHistory"), icon: History }] },
    { id: "people", label: t("shGrpPeople"), items: [
      { id: "vendors", label: t("adminTabVendors"), icon: Store, badge: summary?.shopDocsToReview || null },
      { id: "partners", label: t("adminTabPartners"), icon: UserCheck, badge: summary?.partnersToReview || null },
      { id: "users", label: t("adminTabUsers"), icon: Users }] },
    { id: "catalog", label: t("shGrpCatalog"), items: [
      { id: "products", label: t("adminTabProducts"), icon: Package },
      { id: "batches", label: t("btTab"), icon: Layers },
      { id: "categories", label: t("adminTabCategories"), icon: Tags, badge: summary?.categoriesPending || null }] },
    { id: "sales", label: t("shGrpSales"), items: [
      { id: "coupons", label: t("adminTabCoupons"), icon: Ticket },
      { id: "commission", label: t("adminTabCommission"), icon: Percent },
      { id: "loyalty", label: t("adminTabLoyalty"), icon: Star },
      { id: "ads", label: t("adminTabAds"), icon: Megaphone }] },
    { id: "settings", label: t("shGrpSettings"), items: [
      { id: "delivery", label: t("adminTabDelivery"), icon: Truck },
      { id: "footer", label: t("adminTabFooter"), icon: LayoutList },
      { id: "sitefooter", label: t("adminTabSiteFooter"), icon: PanelBottom }] }
  ];

  async function resetOtp(id) {
    try { const r = await api.post(`/orders/${id}/reset-otp`); setMsg(tr(r.data.message)); onReload?.(); } catch (e) { setMsg(apiError(e)); }
  }
  // Partner list for the history filter
  const [histPartners, setHistPartners] = useState([]);
  useEffect(() => { if (tab === "history") api.get("/admin/partners").then(r => setHistPartners(r.data.partners.filter(p => p.isApproved))).catch(() => {}); }, [tab]);

  // Approve / reject a vendor's category. Approved ones join the built-in list for customers and every shop.
  async function reviewCategory(c, decision) {
    let note = "";
    if (decision === "rejected") {
      const r = window.prompt(t("rejectCategoryPrompt"), "");
      if (r === null) return;
      note = r.trim();
    }
    try {
      const r = await api.patch(`/admin/categories/${c._id}/review`, { decision, note });
      setMsg(tr(r.data.message)); await loadTab("categories"); onReload?.();
    } catch (e) { setMsg(apiError(e)); }
  }
  async function removeCategory(c) {
    if (!window.confirm(t("confirmRemoveCategoryAdmin"))) return;
    try { const r = await api.delete(`/admin/categories/${c._id}`); setMsg(tr(r.data.message)); await loadTab("categories"); onReload?.(); }
    catch (e) { setMsg(apiError(e)); }
  }
  const catCount = st => cats.filter(c => c.status === st).length;
  const shownCats = cats.filter(c => catFilter === "all" || c.status === catFilter);
  const stat = (label, value, onClick) => (
    <button type="button" className="stat clickable" key={label} onClick={onClick}><small>{label}</small><strong>{value ?? "—"}</strong><em>{t("viewList")} ›</em></button>
  );

  const roleTone = { admin: "info", vendor: "ok", delivery: "flash", customer: "muted" };
  const actionBtns = (u, reload) => ["vendor", "delivery"].includes(u.role) && (
    <div className="rowBtns">
      {u.isApproved
        ? <button className="outline small" onClick={async () => { await onApprove(u._id, false); loadTab(reload); }}>{t("revoke")}</button>
        : u.role === "delivery"
          ? <button className="primary small" onClick={() => openTab("partners")}><UserCheck size={14} /> {t("reviewDocs")}</button>
          : <button className="primary small" onClick={async () => { await onApprove(u._id, true); loadTab(reload); }}><CheckCircle size={14} /> {t("approve")}</button>}
    </div>
  );
  const approvalBadge = ok => <Badge tone={ok ? "ok" : "warn"}>{ok ? t("accountActive") : t("approvalPending")}</Badge>;
  const catTone = { approved: "ok", pending: "warn", rejected: "bad" };

  return (
    <DashShell title={t("shAdminPanel")} icon={ShieldCheck} groups={groups} active={tab} onSelect={setTab}>
      {tab === "overview" && (
        <>
          <div className="stats adminStats">
            {stat(t("users"), summary?.users, () => openUsers("all"))}
            {stat(t("customersLabel"), summary?.customers, () => openUsers("customer"))}
            {stat(t("vendorsLabel"), summary?.vendors, () => openUsers("vendor"))}
            {stat(t("deliveryPartnersLabel"), summary?.delivery, () => openUsers("delivery"))}
            {stat(t("pendingApprovals"), summary?.vendorsPending, () => openUsers("pending"))}
            {stat(t("partnersToReview"), summary?.partnersToReview, () => openTab("partners"))}
            {stat(t("activeProducts"), summary?.products, () => openTab("products"))}
            {stat(t("pendingCategories"), summary?.categoriesPending, () => { setCatFilter("pending"); openTab("categories"); })}
            {stat(t("customCategoriesLabel"), summary?.customCategories, () => { setCatFilter("all"); openTab("categories"); })}
            {stat(t("orders"), summary?.orders, () => openTab("orders"))}
            {stat(t("adminTabFraud"), summary?.fraudOpen, () => openTab("fraud"))}
            {stat(t("cmStatCommission"), summary ? `₹${Number(summary.commissionEarned || 0).toLocaleString(locale)}` : null, () => openTab("commission"))}
            {stat(t("cashCollected"), summary ? `₹${Number(summary.revenue).toLocaleString(locale)}` : null, () => openTab("orders"))}
          </div>
          {summary?.ordersByStatus && (
            <section className="panel">
              <h2>{t("ordersByStatus")}</h2>
              <div className="catChips">{STATUSES.map(s => <span className="catChip" key={s}>{t("st_" + s)} <small>{summary.ordersByStatus[s] || 0}</small></span>)}</div>
            </section>
          )}
          <section className="panel">
            <h2>{t("pendingTitle")}</h2>
            {pending.length === 0 ? <p className="muted">{t("noPending")}</p> : pending.map(u => (
              <div className="approval" key={u._id}>
                <div><b>{u.name}</b><small>{u.email} · {t(u.role)} {u.shopName ? `· ${u.shopName}` : ""}</small></div>
                {u.role === "delivery"
                  ? <button className="primary small" onClick={() => openTab("partners")}><UserCheck size={15} /> {t("reviewDocs")}</button>
                  : <>
                    <button className="primary small" onClick={() => onApprove(u._id, true)}><CheckCircle size={15} /> {t("approve")}</button>
                    <button className="outline small" onClick={() => onApprove(u._id, false)}>{t("reject")}</button>
                  </>}
              </div>
            ))}
          </section>
        </>
      )}

      {tab === "vendors" && (
        <section className="panel">
          <h2><Store /> {t("shVendorsTitle")}</h2>
          <DataTable error={listErr} loading={listLoading && vendors.length === 0} rows={vendors} searchText={v => [v.name, v.email, v.phone, v.shopName, v.address].join(" ")} historyScope="vendors" searchPlaceholder={t("shSearchPeople")}
            filters={[{ key: "ok", label: t("shColStatus"), get: v => !!v.isApproved, options: [["true", t("accountActive")], ["false", t("approvalPending")]] }]}
            rowClass={v => (v.isApproved ? "" : "dim")}
            columns={[
              { key: "shopName", label: t("shColShop"), sort: v => v.shopName || "", render: v => <div className="cellMain"><div className="thumb"><Store size={16} /></div><div><b>{v.shopName || t("unnamedShop")}</b>{v.address && <small>{v.address}</small>}</div></div> },
              { key: "name", label: t("shColContact"), render: v => <div>{v.name}<small>{v.email}{v.phone ? ` · ${v.phone}` : ""}</small></div> },
              { key: "productCount", label: t("shColProducts"), sort: v => v.productCount || 0, render: v => v.productCount ?? 0 },
              { key: "isApproved", label: t("shColStatus"), sort: v => (v.isApproved ? 1 : 0), render: v => approvalBadge(v.isApproved) },
              { key: "docs", label: t("sdAdminCol"), sort: v => v.docs?.approved || 0, render: v => { const st = v.docs?.status || "incomplete"; return <Badge tone={{ approved: "ok", pending: "warn", rejected: "bad", expired: "bad" }[st] || "muted"}>{t("sdSt_" + st)}</Badge>; } },
              { key: "act", label: t("shColActions"), sort: false, render: v => (
                <div className="rowBtns">{actionBtns(v, "vendors")}<button type="button" className="outline small" onClick={() => setDocsFor(v)}><FileText size={14} /> {t("sdReview")}</button></div>) }
            ]} />
          {docsFor && <AdminShopDocs vendor={docsFor} onClose={() => setDocsFor(null)} onChanged={() => { loadTab("vendors"); onReload?.(); }} setMsg={setMsg} apiError={apiError} />}
        </section>
      )}

      {tab === "users" && (
        <section className="panel">
          <h2><Users /> {t("shUsersTitle")}</h2>
          <div className="subTabs">
            {["all", "customer", "vendor", "delivery", "admin", "pending"].map(r => <button key={r} className={roleFilter === r ? "active" : ""} onClick={() => setRoleFilter(r)}>{r === "all" ? t("allShort") : r === "pending" ? t("pendingApprovals") : t(r)}</button>)}
          </div>
          <DataTable error={listErr} loading={listLoading && users.length === 0} rows={filteredUsers} searchText={u => [u.name, u.email, u.phone, u.shopName, u.address].join(" ")} historyScope="users" searchPlaceholder={t("shSearchPeople")}
            filters={[{ key: "ok", label: t("shColStatus"), get: u => (["vendor", "delivery"].includes(u.role) ? !!u.isApproved : "na"), options: [["true", t("accountActive")], ["false", t("approvalPending")]] }]}
            columns={[
              { key: "name", label: t("shColName"), render: u => <div className="cellMain"><div className="avatar">{(u.name || "?").trim().charAt(0).toUpperCase()}</div><div><b>{u.name}</b>{u.shopName && <small>🏪 {u.shopName}</small>}</div></div> },
              { key: "contact", label: t("shColContact"), sort: u => u.email || "", render: u => <div>{u.email}{u.phone && <small>{u.phone}</small>}</div> },
              { key: "role", label: t("shColRole"), render: u => <Badge tone={roleTone[u.role] || "muted"}>{t(u.role)}</Badge> },
              { key: "status", label: t("shColStatus"), sort: u => (["vendor", "delivery"].includes(u.role) ? (u.isApproved ? 1 : 0) : 2), render: u => (["vendor", "delivery"].includes(u.role) ? approvalBadge(u.isApproved) : <Badge tone="muted">—</Badge>) },
              { key: "createdAt", label: t("shColJoined"), render: u => fmtDate(u.createdAt) },
              { key: "act", label: t("shColActions"), sort: false, render: u => actionBtns(u, "users") }
            ]} />
        </section>
      )}

      {tab === "partners" && <AdminPartners setMsg={setMsg} apiError={apiError} onReload={onReload} />}

      {tab === "products" && <ProductCatalog admin imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />}

      {tab === "categories" && (
        <section className="panel">
          <h2><Tags /> {t("adminTabCategories")}</h2>
          <p className="muted">{t("adminCategoriesHint")}</p>
          <div className="subTabs">
            {[["all", t("allShort"), cats.length], ["pending", t("catFilterPending"), catCount("pending")], ["approved", t("catFilterApproved"), catCount("approved")], ["rejected", t("catFilterRejected"), catCount("rejected")]].map(([id, label, n]) => (
              <button key={id} className={catFilter === id ? "active" : ""} onClick={() => setCatFilter(id)}>{label} ({n})</button>
            ))}
          </div>
          <DataTable rows={shownCats} empty={cats.length === 0 ? t("noVendorCategories") : t("noCategoriesInFilter")} searchText={c => [c.name, c.vendor?.shopName, c.vendor?.name].join(" ")} searchPlaceholder={t("shSearchCats")}
            columns={[
              { key: "name", label: t("shColCategory"), render: c => <div className="cellMain">{c.image ? <img src={imageUrl(c.image)} alt="" /> : <div className="thumb">🏷️</div>}<div><b>{c.name}</b>{c.status === "rejected" && c.reviewNote && <small>{t("catReason", { note: c.reviewNote })}</small>}</div></div> },
              { key: "vendor", label: t("shColSuggestedBy"), sort: c => c.vendor?.shopName || c.vendor?.name || "", render: c => c.vendor?.shopName || c.vendor?.name || t("unnamedShop") },
              { key: "products", label: t("shColProducts"), sort: c => c.products || 0, render: c => c.products ?? 0 },
              { key: "status", label: t("shColStatus"), render: c => <Badge tone={catTone[c.status] || "muted"}>{t("catStatus_" + c.status)}</Badge> },
              { key: "act", label: t("shColActions"), sort: false, render: c => (
                <div className="rowBtns">
                  {c.status !== "approved" && <button type="button" className="primary small" onClick={() => reviewCategory(c, "approved")}><CheckCircle size={14} /> {t("approveCategory")}</button>}
                  {c.status === "pending" && <button type="button" className="outline small danger" onClick={() => reviewCategory(c, "rejected")}>{t("rejectCategory")}</button>}
                  {c.status !== "pending" && <button type="button" className="outline small danger" aria-label={t("removeCategoryAdmin")} title={t("removeCategoryAdmin")} onClick={() => removeCategory(c)}><Trash2 size={13} /></button>}
                </div>) }
            ]} />
          <SubcategoryManager setMsg={setMsg} apiError={apiError} />
        </section>
      )}

      {tab === "returns" && <ReturnsPanel role="admin" setMsg={setMsg} apiError={apiError} onChanged={loadRetTodo} />}
      {tab === "issues" && <IssuesPanel role="admin" setMsg={setMsg} apiError={apiError} onChanged={loadIssueTodo} />}
      {tab === "chat" && <ChatPanel role="admin" onUnreadChange={setChatUnread} setMsg={setMsg} apiError={apiError} />}
      {tab === "history" && <DeliveryHistory admin partners={histPartners} setMsg={setMsg} apiError={apiError} />}
      {tab === "delivery" && <DeliverySettings setMsg={setMsg} apiError={apiError} />}
      {tab === "fraud" && <FraudPanel setMsg={setMsg} apiError={apiError} onChanged={onReload} />}
      {tab === "commission" && <AdminCommission setMsg={setMsg} apiError={apiError} />}
      {tab === "loyalty" && <LoyaltySettings setMsg={setMsg} apiError={apiError} />}
      {tab === "footer" && <FooterSettings setMsg={setMsg} apiError={apiError} />}
      {tab === "ads" && <AdminAds imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />}
      {tab === "sitefooter" && <SiteFooterSettings setMsg={setMsg} apiError={apiError} />}
      {tab === "batches" && <BatchManager role="admin" setMsg={setMsg} apiError={apiError} />}
      {tab === "coupons" && <CouponManager admin setMsg={setMsg} apiError={apiError} imageUrl={imageUrl} />}

      {tab === "orders" && <BatchAssign orders={orders} partners={partners} onAssigned={onReload} setMsg={setMsg} apiError={apiError} />}
      {tab === "orders" && <section className="panel"><h2>{t("allOrders")}</h2><OrderList orders={orders} admin onResetOtp={resetOtp} onStatus={onStatus} onAssign={onAssign} onRefundDecision={onRefundDecision} partners={partners} /></section>}
    </DashShell>
  );
}

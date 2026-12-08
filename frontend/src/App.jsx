import React, { useEffect, useState } from "react";
import { ShoppingBasket, Store, Truck, ShieldCheck, LogOut, Globe, UserCircle } from "lucide-react";
import NotificationBell from "./components/NotificationBell";
import api, { API_URL } from "./api";
import InstallApp from "./components/InstallApp";
import { useLang, LANGUAGES } from "./i18n";
import CustomerArea from "./components/CustomerArea";
import VendorArea from "./components/VendorArea";
import AdminArea from "./components/AdminArea";
import { ShopDocumentsPage } from "./components/ShopDocuments";
import DeliveryArea from "./components/DeliveryArea";
import ProfilePage from "./components/ProfilePage";
import { FaqSection, HelpButton } from "./components/HelpCenter";
import SearchLinks from "./components/SearchLinks";
import SiteFooter from "./components/SiteFooter";

function App() {
  const { t, tr, lang, setLang } = useLang();
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "customer", shopName: "", address: "" });
  const [orders, setOrders] = useState([]);
  const [pending, setPending] = useState([]);
  const [summary, setSummary] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState("home"); // "home" | "profile"
  const [reset, setReset] = useState({ token: "", email: "", password: "", confirm: "" });

  const roles = [
    { id: "customer", label: t("customer"), desc: t("customerDesc"), icon: ShoppingBasket },
    { id: "vendor", label: t("vendor"), desc: t("vendorDesc"), icon: Store },
    { id: "delivery", label: t("delivery"), desc: t("deliveryDesc"), icon: Truck }
  ];

  const update = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const apiError = e => e.response ? (tr(e.response.data?.message) || t("somethingWrong")) : t("serverUnreachable", { url: API_URL });
  const apiBase = API_URL.replace(/\/api\/?$/, "");
  const imageUrl = x => (x ? `${apiBase}${x}` : "");

  // Delivery partners: pick up Admin's document decisions without a new login.
  // Only touches the user when the verification actually changed, so it cannot cause a reload loop.
  async function refreshMe() {
    try {
      const r = (await api.get("/auth/me")).data.user;
      setUser(prev => {
        if (!prev || (prev.isApproved === r.isApproved && JSON.stringify(prev.verification) === JSON.stringify(r.verification))) return prev;
        localStorage.setItem("gd_user", JSON.stringify(r));
        return r;
      });
    } catch { /* ignore */ }
  }
  async function loadOrders() {
    try { const o = await api.get("/orders/mine"); setOrders(o.data.orders); } catch { /* ignore */ }
    if (user?.role === "delivery") refreshMe();
  }

  function footerHome() { setView("home"); window.scrollTo({ top: 0, behavior: "smooth" }); }
  // "Sell / Deliver with ApnaKart" for signed-out visitors: open sign-up with that role chosen
  function footerJoin(role) { setMode("register"); update("role", role); window.scrollTo({ top: 0, behavior: "smooth" }); }

  // Footer city links: show the shops of that city
  function footerCity(area) {
    const send = () => window.dispatchEvent(new CustomEvent("apnakart:area", { detail: { area } }));
    if (view !== "home") { setView("home"); setTimeout(send, 80); } else send();
  }
  // Footer search links: go back to the shop if needed, then tell it what to search for
  function footerSearch(q) {
    const send = () => window.dispatchEvent(new CustomEvent("apnakart:search", { detail: { q } }));
    if (view !== "home") { setView("home"); setTimeout(send, 80); } else send();
  }

  async function load() {
    if (!user) return;
    await loadOrders();
    if (user.role === "admin") {
      try {
        const [s, u] = await Promise.all([api.get("/admin/summary"), api.get("/admin/pending-users")]);
        setSummary(s.data); setPending(u.data.users);
      } catch (e) { setMsg(apiError(e)); }
    }
  }

  useEffect(() => {
    // Opened from a password-reset email: /?reset=TOKEN&email=you@example.com
    const params = new URLSearchParams(window.location.search);
    if (params.get("reset") && params.get("email")) {
      setReset(r => ({ ...r, token: params.get("reset"), email: params.get("email") }));
      setMode("reset");
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }
    const saved = localStorage.getItem("gd_user");
    if (!saved) return;
    setUser(JSON.parse(saved));
    // Refresh the profile so admin approvals show up without logging in again
    api.get("/auth/me").then(r => { localStorage.setItem("gd_user", JSON.stringify(r.data.user)); setUser(r.data.user); }).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [user]);

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true); setMsg("");
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const payload = mode === "login" ? { email: form.email, password: form.password } : form;
      const r = await api.post(path, payload);
      localStorage.setItem("gd_token", r.data.token);
      localStorage.setItem("gd_user", JSON.stringify(r.data.user));
      setUser(r.data.user); setMsg(t("welcome"));
    } catch (e) { setMsg(apiError(e)); } finally { setBusy(false); }
  }

  async function submitForgot(e) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { const r = await api.post("/auth/forgot-password", { email: form.email }); setMsg(tr(r.data.message)); }
    catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }
  async function submitReset(e) {
    e.preventDefault(); setMsg("");
    if (reset.password !== reset.confirm) { setMsg(t("passwordsMismatch")); return; }
    setBusy(true);
    try {
      const r = await api.post("/auth/reset-password", { token: reset.token, email: reset.email, password: reset.password });
      setMsg(tr(r.data.message)); setReset({ token: "", email: "", password: "", confirm: "" }); setMode("login");
    } catch (er) { setMsg(apiError(er)); } finally { setBusy(false); }
  }
  function updateUser(u) { localStorage.setItem("gd_user", JSON.stringify(u)); setUser(u); }

  function logout() {
    const keep = localStorage.getItem("gd_lang");
    localStorage.clear();
    if (keep) localStorage.setItem("gd_lang", keep);
    setUser(null); setOrders([]); setView("home"); setMsg(t("loggedOut"));
  }

  async function vendorAvailability(id, response, reason) {
    try { await api.patch(`/orders/${id}/availability`, { response, reason }); setMsg(t("responseSent")); loadOrders(); } catch (e) { setMsg(apiError(e)); }
  }
  async function orderCall(fn) {
    try { const r = await fn(); if (r?.data?.message) setMsg(tr(r.data.message)); await loadOrders(); } catch (e) { setMsg(apiError(e)); await loadOrders(); }
  }
  const cancelOrder = (id, reason) => orderCall(() => api.patch(`/orders/${id}/cancel`, { reason }));
  const requestRefund = (id, reason) => orderCall(() => api.post(`/orders/${id}/refund-request`, { reason }));
  const decideRefund = (id, decision, note) => orderCall(() => api.patch(`/orders/${id}/refund`, { decision, note }));
  const assignOrder = (id, partnerId) => orderCall(() => api.patch(`/orders/${id}/assign`, { partnerId }));
  const claimOrder = id => orderCall(() => api.post(`/orders/${id}/claim`));
  const acceptOrder = id => orderCall(() => api.post(`/orders/${id}/accept`));
  const declineOrder = (id, reason) => orderCall(() => api.post(`/orders/${id}/decline`, { reason }));

  async function approve(id, approved) { try { await api.patch(`/admin/users/${id}/approve`, { approved }); load(); } catch (e) { setMsg(apiError(e)); } }
  async function changeStatus(id, status, extra = {}) { try { await api.patch(`/orders/${id}/status`, { status, ...extra }); loadOrders(); } catch (e) { setMsg(apiError(e)); } }

  const LangSwitch = (
    <label className="langSwitch" title={t("language")}>
      <Globe size={16} />
      <select aria-label={t("language")} value={lang} onChange={e => setLang(e.target.value)}>
        {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="app">
      <header>
        <div className="brand">
          <img className="brandLogo" src="/logo.svg" alt="ApnaKart" />
        </div>
        <div className="headerRight">
          {LangSwitch}
          {user ? (
            <>
              <span className="userTag">{user.name} · {t(user.role)}</span>
              <NotificationBell onNew={loadOrders} />
              <button className="outline small" onClick={() => setView(v => v === "profile" ? "home" : "profile")}><UserCircle size={16} /> {t("profile")}</button>
              <button className="outline small" onClick={logout}><LogOut size={16} /> {t("logout")}</button>
            </>
          ) : <span className="tagline">{t("tagline")}</span>}
        </div>
      </header>

      {msg && <div className="notice">{msg}<button onClick={() => setMsg("")}>×</button></div>}

      {!user ? (
        <main className="authWrap">
          <section className="hero">
            <span className="eyebrow">{t("heroEyebrow")}</span>
            <h1>{t("heroTitle1")} <em>{t("heroTitle2")}</em></h1>
            <p>{t("heroText")}</p>
            <div className="heroPills"><span>{t("pill1")}</span><span>{t("pill2")}</span><span>{t("pill3")}</span></div>
          </section>
          <section className="authCard">
            {(mode === "login" || mode === "register") && (
              <div className="tabs">
                <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>{t("login")}</button>
                <button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>{t("createAccount")}</button>
              </div>
            )}
            {mode === "forgot" && (
              <>
                <h2>{t("forgotTitle")}</h2>
                <p className="muted">{t("forgotSub")}</p>
                <form onSubmit={submitForgot}>
                  <label>{t("email")}<input required type="email" value={form.email} onChange={e => update("email", e.target.value)} placeholder="you@example.com" /></label>
                  <button className="primary full" disabled={busy}>{busy ? t("pleaseWait") : t("sendResetLink")}</button>
                </form>
                <button type="button" className="linkBtn" onClick={() => setMode("login")}>{t("backToLogin")}</button>
              </>
            )}
            {mode === "reset" && (
              <>
                <h2>{t("resetTitle")}</h2>
                <p className="muted">{t("resetSub", { email: reset.email })}</p>
                <form onSubmit={submitReset}>
                  <label>{t("newPassword")}<input required minLength="8" type="password" autoComplete="new-password" value={reset.password} onChange={e => setReset({ ...reset, password: e.target.value })} placeholder={t("passwordPh")} /></label>
                  <label>{t("confirmPassword")}<input required minLength="8" type="password" autoComplete="new-password" value={reset.confirm} onChange={e => setReset({ ...reset, confirm: e.target.value })} /></label>
                  <button className="primary full" disabled={busy}>{busy ? t("pleaseWait") : t("setNewPassword")}</button>
                </form>
                <button type="button" className="linkBtn" onClick={() => setMode("login")}>{t("backToLogin")}</button>
              </>
            )}
            {(mode === "login" || mode === "register") && (<>
            <h2>{mode === "login" ? t("welcomeBack") : t("joinUs")}</h2>
            <p className="muted">{mode === "login" ? t("loginSub") : t("registerSub")}</p>
            <form onSubmit={submitAuth}>
              {mode === "register" && (
                <>
                  <label>{t("fullName")}<input required value={form.name} onChange={e => update("name", e.target.value)} placeholder={t("fullNamePh")} /></label>
                  <label>{t("mobile")}<input value={form.phone} onChange={e => update("phone", e.target.value)} placeholder={t("mobilePh")} /></label>
                  <label className="field">{t("chooseRole")}
                    <div className="roleGrid">
                      {roles.map(r => (
                        <button type="button" key={r.id} className={`roleChoice ${form.role === r.id ? "chosen" : ""}`} onClick={() => update("role", r.id)}>
                          <r.icon /><b>{r.label}</b><small>{r.desc}</small>
                        </button>
                      ))}
                    </div>
                  </label>
                  {form.role === "vendor" && <label>{t("shopName")}<input required value={form.shopName} onChange={e => update("shopName", e.target.value)} placeholder={t("shopNamePh")} /></label>}
                  <label>{t("addressArea")}<input value={form.address} onChange={e => update("address", e.target.value)} placeholder={t("addressPh")} /></label>
                </>
              )}
              <label>{t("email")}<input required type="email" value={form.email} onChange={e => update("email", e.target.value)} placeholder="you@example.com" /></label>
              <label>{t("password")}<input required minLength="8" type="password" value={form.password} onChange={e => update("password", e.target.value)} placeholder={t("passwordPh")} /></label>
              <button className="primary full" disabled={busy}>{busy ? t("pleaseWait") : mode === "login" ? t("login") : t("createAccount")}</button>
              {mode === "login" && <button type="button" className="linkBtn" onClick={() => setMode("forgot")}>{t("forgotPassword")}</button>}
            </form>
            </>)}
            <small className="fine">{t("authFine")}</small>
          </section>
        </main>
      ) : (
        <main className={`dashboard${view === "home" && (user.role === "admin" || (user.role === "vendor" && user.isApproved)) ? " wide" : ""}`}>
          <div className="welcome">
            <div>
              <span className="eyebrow">{t("yourSpace")}</span>
              <h1>{t("hello")}, {user.name.split(" ")[0]} 👋</h1>
              <p className="muted">{t("signedInAs")} <b>{t(user.role)}</b>.</p>
            </div>
            {user.role === "delivery"
              ? <span className={`status ${user.verification?.verified ? "approved" : "pending"}`}>{user.verification?.verified ? t("vstatus_approved") : t("vstatus_" + (user.verification?.status === "approved" ? "suspended" : user.verification?.status || "incomplete"))}</span>
              : <span className={`status ${user.isApproved ? "approved" : "pending"}`}>{user.isApproved ? t("accountActive") : t("approvalPending")}</span>}
          </div>

          {view === "profile" && <ProfilePage user={user} onUserChange={updateUser} onBack={() => setView("home")} setMsg={setMsg} apiError={apiError} />}

          {view === "home" && user.role === "customer" && (
            <CustomerArea user={user} orders={orders} reloadOrders={loadOrders} setMsg={setMsg} apiError={apiError} imageUrl={imageUrl}
              onUserChange={updateUser} onCancel={cancelOrder} onRefund={requestRefund} openProfile={() => setView("profile")} />
          )}

          {view === "home" && user.role === "vendor" && (
            !user.isApproved ? (
              <>
                <div className="pendingBox"><ShieldCheck /><h2>{t("vendorApproval")}</h2><p>{t("vendorApprovalText")}</p></div>
                <ShopDocumentsPage setMsg={setMsg} apiError={apiError} />
              </>
            ) : (
              <VendorArea user={user} onLogout={logout} orders={orders} reloadOrders={loadOrders} setMsg={setMsg} apiError={apiError} imageUrl={imageUrl} onStatus={changeStatus} onAvailability={vendorAvailability} />
            )
          )}

          {/* Delivery partners always get their dashboard: until Admin approves every document it shows the Documents tab and keeps order actions locked */}
          {view === "home" && user.role === "delivery" && (
            <DeliveryArea user={user} orders={orders} onClaim={claimOrder} onAccept={acceptOrder} onDecline={declineOrder} onReload={loadOrders} onStatus={changeStatus}
              onChanged={refreshMe} setMsg={setMsg} apiError={apiError} />
          )}

          {view === "home" && user.role === "admin" && (
            <AdminArea summary={summary} pending={pending} orders={orders} onApprove={approve} onStatus={changeStatus} onAssign={assignOrder} onRefundDecision={decideRefund} onReload={load} imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />
          )}
        </main>
      )}

      <FaqSection key={user?.role || "guest"} role={user?.role || "guest"} />
      <HelpButton role={user?.role || "guest"} />
      <InstallApp />
      {user?.role === "customer" && <SearchLinks onPick={footerSearch} onPickCity={footerCity} />}
      <SiteFooter user={user} onHome={footerHome} onJoin={footerJoin} />
    </div>
  );
}

export default App;

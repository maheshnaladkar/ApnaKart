import React, { useEffect, useMemo, useRef, useState } from "react";
import PinLocationButton from "./PinLocationButton";
import { Package, Scale, Heart, ShoppingCart, Search, Banknote, Trash2, Minus, Plus, SlidersHorizontal, ChevronRight, RotateCcw, Zap, Bell, BellRing, MapPin, MessageCircle } from "lucide-react";
import api from "../api";
import { useLang } from "../i18n";
import OrderList from "./OrderList";
import ReturnsPanel from "./ReturnsPanel";
import IssuesPanel from "./IssuesPanel";
import IssueReportModal from "./IssueReportModal";
import ChatPanel from "./ChatPanel";
import useChatUnread from "../useChatUnread";
import ReturnRequestModal from "./ReturnRequestModal";
import ReceiptModal from "./ReceiptModal";
import ShopCard from "./ShopCard";
import { couponTitle } from "../couponText";
import { stepOf, fmtNum } from "../units";
import { RatingChip, ReviewsModal, RateOrderModal } from "./Reviews";
import { Countdown } from "./Countdown";
import CompareModal from "./CompareModal";
import FreshnessTag from "./Freshness";
import SearchBox from "./SearchBox";
import ShelfRow from "./ShelfRow";
import AreaPicker from "./AreaPicker";
import AdBanner from "./AdBanner";
import { logSearch } from "../trending";
import { addRecent } from "../searchHistory";

import { pname, pnameAlt } from "../productName";
import { checkoutProblem } from "../checkout";
const DEFAULT_CATEGORIES = ["Groceries", "Fruits", "Vegetables", "Dairy", "Bakery", "Snacks", "Beverages", "Household", "Clothing & Fashion"];
const DEFAULT_FILTERS = { q: "", category: "all", subcategory: "", minPrice: "", maxPrice: "", inStock: false, onSale: false, sort: "new", vendor: "" };
// "6 – 8 pm" in the user's language
export const slotLabel = (x, locale) => {
  const f = d => new Date(d).toLocaleTimeString(locale, { hour: "numeric", timeZone: "Asia/Kolkata" });
  return `${f(x.start)} – ${f(x.end)}`;
};
// "8 AM" in the user's language
const hourLabel = (h, locale) => new Date(2000, 0, 1, h).toLocaleTimeString(locale, { hour: "numeric" });
const MAX_QTY = 50;
const CAT_EMOJI = { Groceries: "🛒", Fruits: "🍎", Vegetables: "🥕", Dairy: "🥛", Bakery: "🍞", Snacks: "🍿", Beverages: "🥤", Household: "🧴", "Clothing & Fashion": "👗" };
const catEmoji = c => CAT_EMOJI[c] || "🏷️";

function QtyStepper({ value, max, onChange, step = 1, unit = "" }) {
  const { t } = useLang();
  return (
    <div className="stepper">
      <button type="button" aria-label={t("qtyDec")} onClick={() => onChange(Math.max(step, value - step))} disabled={value <= step}><Minus size={14} /></button>
      <span>{fmtNum(value)}{unit ? ` ${unit}` : ""}</span>
      <button type="button" aria-label={t("qtyInc")} onClick={() => onChange(Math.min(max, value + step))} disabled={value + step > max}><Plus size={14} /></button>
    </div>
  );
}

export default function CustomerArea({ user, orders, reloadOrders, setMsg, apiError, imageUrl, onUserChange, onCancel, onRefund, openProfile }) {
  const { t, tr, locale, lang } = useLang();
  const cartKey = `gd_cart_${user.id}`;
  const [tab, setTab] = useState("shop");
  const [reportOrder, setReportOrder] = useState(null); // order a problem is being reported on
  const [returnOrder, setReturnOrder] = useState(null); // delivered order whose items are being returned
  const [products, setProducts] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const areaKey = `gd_area_${user.id}`;
  const [area, setAreaState] = useState(() => { try { return localStorage.getItem(areaKey) || ""; } catch { return ""; } }); // pincode or city, "" = all areas
  const setArea = (v, say = true) => {
    const next = String(v || "").replace(/\s+/g, " ").trim();
    setAreaState(next);
    try { next ? localStorage.setItem(areaKey, next) : localStorage.removeItem(areaKey); } catch { /* private mode */ }
    if (say) setMsg(next ? t("areaSet", { area: next }) : t("areaCleared"));
  };
  const [alertIds, setAlertIds] = useState([]); // out-of-stock products this customer asked to hear about
  const [priceIds, setPriceIds] = useState([]); // products this customer watches for a lower price
  const [sizePick, setSizePick] = useState({}); // chosen size per item group
  const [wishIds, setWishIds] = useState([]);
  const [wishProducts, setWishProducts] = useState([]);
  const [cart, setCart] = useState(() => { try { return JSON.parse(localStorage.getItem(cartKey)) || []; } catch { return []; } });
  const saved = user.addresses || [];
  const defaultSaved = saved.find(a => a.isDefault) || saved[0];
  const [addressId, setAddressId] = useState(defaultSaved ? defaultSaved.id : "new"); // saved address id, or "new" to type one
  const [address, setAddress] = useState(user.address || "");
  const [saveNew, setSaveNew] = useState(false);
  const [receiptId, setReceiptId] = useState(null); // receipt shown right after a purchase
  const [pin, setPin] = useState(null); // optional exact location of a typed address
  const [newLabel, setNewLabel] = useState("Home");
  const [slots, setSlots] = useState([]);          // bookable delivery windows
  const [slotId, setSlotId] = useState("");
  const [slotsReason, setSlotsReason] = useState("");   // why the list can be empty: "closed" | "full" | ""
  const [slotInfo, setSlotInfo] = useState({ leadMinutes: 60, openHour: 8, closeHour: 21 });
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsLoaded, setSlotsLoaded] = useState(false);  // false until the first answer: no "no slots" message before we really know
  const [slotNote, setSlotNote] = useState("");          // "your slot is no longer available", after a refresh dropped it
  const [checkoutError, setCheckoutError] = useState(null); // { field: "slot" | "address", text }: shown right where it must be fixed
  const slotIdRef = useRef(""), slotsRef = useRef([]), addrFirst = useRef(true);
  const slotPickerRef = useRef(null), addrBoxRef = useRef(null), addrInputRef = useRef(null);
  slotIdRef.current = slotId; slotsRef.current = slots;
  const [quote, setQuote] = useState(null);         // delivery fee for the cart
  const [busy, setBusy] = useState(false);
  const [catalogEstimate, setCatalogEstimate] = useState(null);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [catImages, setCatImages] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  const [shops, setShops] = useState([]);
  const [chatStart, setChatStart] = useState(null); // asks the Chat tab to open a new chat (with a shop or support)
  const [chatUnread, setChatUnread] = useChatUnread(tab);
  const [coupons, setCoupons] = useState([]);       // offers anyone can use right now
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState(null);     // { code, discount, description } once a code is accepted by the server
  const [couponBusy, setCouponBusy] = useState(false);
  const [loyalty, setLoyalty] = useState(null);           // { balance, rule, history }: reward points
  const [usePoints, setUsePoints] = useState(false);       // spend the most points allowed on this order
  const [showPointsLog, setShowPointsLog] = useState(false);
  const [buyAgain, setBuyAgain] = useState([]);    // products ordered before, still in stock
  const [reviewed, setReviewed] = useState({});     // my ratings: { "product:ID" | "shop:ID": { rating, comment } }
  const [rateOrder, setRateOrder] = useState(null); // delivered order being rated
  const [compareId, setCompareId] = useState(null); // product whose prices are being compared between shops
  const [reviewsFor, setReviewsFor] = useState(null); // { kind, id, title } whose reviews are open
  const [deals, setDeals] = useState({ flash: [], dealOfDay: [], featured: [], deals: [], dealEndsAt: null }); // flash sales, deal of the day, pinned, discounted
  const [skew, setSkew] = useState(0);              // server clock minus this device's clock, so countdowns are right even if the phone clock is off
  const dealSig = useRef(null);
  const lastRefresh = useRef(0);
  const debounce = useRef();

  useEffect(() => { localStorage.setItem(cartKey, JSON.stringify(cart)); }, [cart]);
  // A finished search (Enter, a suggestion or a footer link): remember it for "recent" and tell the server for "trending"
  function commitSearch(q) { addRecent(user.id, q); logSearch(q); }
  function runSearch(q) {
    setTab("shop");
    setFilters({ ...DEFAULT_FILTERS, q });
    commitSearch(q);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  // Footer "Trending / Popular Searches" links ask the shop to run a search
  useEffect(() => {
    const onSearch = e => {
      const q = String(e.detail?.q || "").trim();
      if (q) runSearch(q);
    };
    // Footer city links choose the area instead
    const onArea = e => {
      const a = String(e.detail?.area || "").trim();
      if (!a) return;
      setTab("shop"); setFilters(DEFAULT_FILTERS); setArea(a);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("apnakart:search", onSearch);
    window.addEventListener("apnakart:area", onArea);
    return () => { window.removeEventListener("apnakart:search", onSearch); window.removeEventListener("apnakart:area", onArea); };
  }, []);
  // Keep the picker valid when addresses are added/removed on the profile page
  useEffect(() => {
    if (addressId !== "new" && !saved.some(a => a.id === addressId)) setAddressId(defaultSaved ? defaultSaved.id : "new");
  }, [user.addresses]);

  // Search + filters (debounced so we do not call the API on every keystroke)
  useEffect(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      const params = {};
      if (filters.q.trim()) params.q = filters.q.trim();
      if (filters.category !== "all") params.category = filters.category;
      if (filters.category !== "all" && filters.subcategory) params.subcategory = filters.subcategory;
      if (filters.minPrice !== "") params.minPrice = filters.minPrice;
      if (filters.maxPrice !== "") params.maxPrice = filters.maxPrice;
      if (filters.inStock) params.inStock = 1;
      if (filters.onSale) params.onSale = 1;
      if (filters.vendor) params.vendor = filters.vendor;
      params.sort = filters.sort;
      if (area) params.area = area;
      try { const r = await api.get("/products", { params }); setProducts(r.data.products); }
      catch (e) { setMsg(apiError(e)); }
    }, 300);
    return () => clearTimeout(debounce.current);
  }, [filters, area]);

  async function loadWishlist() {
    try { const r = await api.get("/wishlist"); setWishIds(r.data.ids); setWishProducts(r.data.products); } catch { /* ignore */ }
  }
  useEffect(() => { loadWishlist(); }, []);
  // Filters inside the chosen category: only the ones that have products in stock (optionally just this shop's)
  const [subOptions, setSubOptions] = useState([]);
  useEffect(() => {
    if (filters.category === "all") { setSubOptions([]); return; }
    let live = true;
    const params = { category: filters.category };
    if (filters.vendor) params.vendor = filters.vendor;
    if (area) params.area = area;
    api.get("/categories/subcategories", { params }).then(r => { if (live) setSubOptions(r.data.items || []); }).catch(() => { if (live) setSubOptions([]); });
    return () => { live = false; };
  }, [filters.category, filters.vendor, area]);
  const subLabel = s => (t("sub_" + s) !== "sub_" + s ? t("sub_" + s) : s);
  useEffect(() => { api.get("/categories").then(r => { setCategories([...r.data.defaults, ...r.data.custom]); setCatImages(r.data.images || {}); }).catch(() => {}); }, []);
  const loadBuyAgain = () => api.get("/orders/buy-again").then(r => setBuyAgain(r.data.products)).catch(() => {});
  const loadReviewed = () => api.get("/reviews/mine").then(r => setReviewed(r.data.reviewed)).catch(() => {});
  // Refresh when an order is placed, changes status, or gets delivered (the poll below changes `orders` every time, so compare a signature)
  const orderSig = orders.map(o => o._id + o.status).join();
  useEffect(() => { loadBuyAgain(); loadReviewed(); }, [orderSig]);
  // Live tracking: while something is on its way, check for updates every 20 seconds
  const hasActive = orders.some(o => ["placed", "accepted", "packed", "out_for_delivery"].includes(o.status));
  useEffect(() => {
    if (!hasActive || tab !== "orders") return;
    const id = setInterval(() => { if (!document.hidden) reloadOrders(); }, 20000);
    return () => clearInterval(id);
  }, [hasActive, tab]);
  const loadCoupons = () => api.get("/coupons/available").then(r => setCoupons(r.data.coupons)).catch(() => {});
  useEffect(() => { loadCoupons(); }, []);
  const loadLoyalty = () => api.get("/loyalty").then(r => setLoyalty(r.data)).catch(() => {});
  // Reload when orders change: a delivered order adds points, a cancelled one gives them back
  const ordersSig = orders.map(o => `${o._id}:${o.status}:${o.pointsUsed || 0}`).join("|");
  useEffect(() => { loadLoyalty(); }, [ordersSig]);
  // Deals: flash sales, deal of the day and pinned products. Re-checked every minute while the shop is open, so a sale that
  // starts or ends shows up (and the product list is refreshed with the new prices).
  const loadDeals = () => api.get("/products/deals").then(r => {
    setDeals(r.data);
    setSkew(new Date(r.data.serverTime).getTime() - Date.now());
    const sig = [...r.data.flash, ...r.data.dealOfDay].map(p => p._id).join();
    if (dealSig.current !== null && dealSig.current !== sig) setFilters(f => ({ ...f }));
    dealSig.current = sig;
  }).catch(() => {});
  // A countdown reached zero: refresh once (not once per card), a moment later so the server agrees the sale is over
  const refreshDeals = () => {
    const n = Date.now();
    if (n - lastRefresh.current < 3000) return;
    lastRefresh.current = n;
    setTimeout(() => { loadDeals(); setFilters(f => ({ ...f })); }, 1200);
  };
  useEffect(() => {
    loadDeals();
    if (tab !== "shop") return;
    const id = setInterval(() => { if (!document.hidden) loadDeals(); }, 60000);
    return () => clearInterval(id);
  }, [tab]);
  const loadShops = () => api.get("/shops", { params: area ? { area } : {} }).then(r => setShops(r.data.shops)).catch(() => {});
  useEffect(() => { loadShops(); }, [area]);
  useEffect(() => { api.get("/orders/estimate", { params: { vendors: 1 } }).then(r => setCatalogEstimate(r.data)).catch(() => {}); }, []);

  // Delivery slots. The customer must pick one themselves (nothing is chosen for them). The list is checked again when the
  // cart opens, every minute while it stays open, whenever the delivery address changes, and once more right before the
  // order is sent. A chosen slot that is gone by then (full, or too close to start) is cleared with a clear message.
  const slotText = x => `${x.dayOffset === 0 ? t("today") : t("tomorrow")}, ${slotLabel(x, locale)}`;
  async function loadSlots({ quiet = false } = {}) {
    if (!quiet) setSlotsLoading(true);
    try {
      const r = await api.get("/orders/slots");
      const list = r.data.slots, reason = r.data.reason || "", cur = slotIdRef.current;
      let gone = "";
      if (cur && !list.some(x => x.id === cur && !x.full)) {
        const was = slotsRef.current.find(x => x.id === cur);
        gone = was ? t("slotGoneNamed", { slot: slotText(was) }) : t("slotGoneMsg");
        setSlotId(""); setSlotNote(gone);
      }
      setSlots(list); setSlotsReason(reason); setSlotsLoaded(true);
      setSlotInfo({ leadMinutes: r.data.leadMinutes ?? 60, openHour: r.data.openHour ?? 8, closeHour: r.data.closeHour ?? 21 });
      return { list, reason, gone };
    } catch (err) { if (!quiet) setMsg(apiError(err)); return null; } finally { setSlotsLoading(false); }
  }
  useEffect(() => {
    if (tab !== "cart") return;
    loadSlots();
    const id = setInterval(() => { if (!document.hidden) loadSlots({ quiet: true }); }, 60000);
    return () => clearInterval(id);
  }, [tab, locale]); // (also when the language changes, so messages are in the right language)
  // A different delivery address was picked: check slot availability again for it
  useEffect(() => {
    if (addrFirst.current) { addrFirst.current = false; return; }
    if (tab === "cart") loadSlots();
  }, [addressId, user.addresses]);
  // Messages go away as soon as the customer fixes what they point at
  useEffect(() => { if (slotId) { setSlotNote(""); setCheckoutError(c => (c?.field === "slot" ? null : c)); } }, [slotId]);
  useEffect(() => { setCheckoutError(c => (c?.field === "address" ? null : c)); }, [addressId, address]);
  useEffect(() => {
    if (!cart.length) { setQuote(null); return; }
    let stop = false;
    api.post("/orders/quote", { items: cart.map(c => ({ product: c.productId, quantity: c.quantity })) }).then(r => { if (!stop) setQuote(r.data); }).catch(() => {});
    return () => { stop = true; };
  }, [cart, tab === "cart"]);
  // The server's prices win: if a flash sale started or ended since an item was added, fix the cart line (and tell the customer)
  useEffect(() => {
    if (!quote?.prices) return;
    const changed = cart.filter(c => { const s = quote.prices[c.productId]; return s && s.price !== c.price; });
    const same = (a, b) => (a || null) === (b || null);
    const stale = cart.some(c => { const s = quote.prices[c.productId]; return s && (s.price !== c.price || (s.mrp || 0) !== (c.mrp || 0) || !same(s.flashEndsAt, c.flashEndsAt)); });
    if (!stale) return;
    if (changed.length) setMsg(t("cartPricesUpdated"));
    setCart(prev => prev.map(c => { const s = quote.prices[c.productId]; return s ? { ...c, price: s.price, mrp: s.mrp || 0, flashEndsAt: s.flashEndsAt || null } : c; }));
  }, [quote]);

  async function toggleWish(p) {
    const has = wishIds.includes(p._id);
    try {
      if (has) await api.delete(`/wishlist/${p._id}`); else await api.put(`/wishlist/${p._id}`);
      await loadWishlist();
    } catch (e) { setMsg(apiError(e)); }
  }

  const inCartQty = id => cart.find(c => c.productId === id)?.quantity || 0;

  const cartEntry = (p, quantity) => ({ productId: p._id, name: p.name, nameI18n: p.nameI18n, unit: p.unit || "", soldByWeight: !!p.soldByWeight, step: stepOf(p), price: p.price, mrp: p.mrp || 0, flashEndsAt: p.flash?.endsAt || null, image: p.image, stock: p.stock, category: p.category, vendorId: p.vendor?._id || p.vendor, vendorName: p.vendor?.shopName || p.vendor?.name || "", quantity });

  function addToCart(p, qty = stepOf(p), quiet = false) {
    if (p.stock <= 0) return;
    setCart(prev => {
      const existing = prev.find(c => c.productId === p._id);
      const nextQty = Math.min(p.stock, MAX_QTY, (existing?.quantity || 0) + qty);
      const entry = cartEntry(p, nextQty);
      return existing ? prev.map(c => c.productId === p._id ? entry : c) : [...prev, entry];
    });
    if (!quiet) setMsg(t("addedToCart"));
  }
  const setCartQty = (id, q) => setCart(prev => prev.map(c => c.productId === id ? { ...c, quantity: q } : c));
  const removeFromCart = id => setCart(prev => prev.filter(c => c.productId !== id));

  const cartCount = cart.length; // lines, since weight quantities are fractions
  const subtotal = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  const discount = applied ? Math.min(applied.discount, subtotal) : 0;
  const deliveryFee = quote?.deliveryFee || 0;
  // Reward points are spent after the coupon. The server checks the same limits again when the order is placed.
  const rule = loyalty?.rule;
  const afterCoupon = Math.max(0, subtotal - discount);
  const maxPoints = rule?.enabled && rule.pointValue > 0
    ? Math.max(0, Math.min(Math.floor(loyalty.balance || 0), Math.floor((afterCoupon * rule.maxRedeemPercent / 100) / rule.pointValue + 1e-9)))
    : 0;
  const pointsToUse = usePoints ? maxPoints : 0;
  const pointsDiscount = Math.round(pointsToUse * (rule?.pointValue || 0) * 100) / 100;
  const willEarn = rule?.enabled ? Math.floor(((afterCoupon - pointsDiscount) / 100) * rule.earnPer100 + 1e-9) : 0;
  const payable = Math.max(0, afterCoupon - pointsDiscount) + deliveryFee;
  const cartLines = () => cart.map(c => ({ product: c.productId, quantity: c.quantity }));

  // The server decides whether a code works (and how much it saves); prices come from the database
  async function applyCoupon(code) {
    const c = String(code ?? couponInput).trim();
    if (!c || !cart.length) return;
    setCouponBusy(true);
    try {
      const r = await api.post("/coupons/validate", { code: c, items: cartLines() });
      setApplied({ code: r.data.code, discount: r.data.discount, description: r.data.description });
      setCouponInput(""); setMsg(t("couponAppliedMsg"));
    } catch (e) { setMsg(apiError(e)); } finally { setCouponBusy(false); }
  }
  // Quantities changed: re-check the applied coupon, and drop it if it no longer fits the cart
  useEffect(() => {
    if (!applied) return;
    if (!cart.length) { setApplied(null); return; }
    let stop = false;
    const id = setTimeout(async () => {
      try { const r = await api.post("/coupons/validate", { code: applied.code, items: cartLines() }); if (!stop) setApplied(a => (a ? { ...a, discount: r.data.discount } : a)); }
      catch (e) { if (!stop) { setApplied(null); setMsg(t("couponNoLongerValid", { reason: apiError(e) })); } }
    }, 300);
    return () => { stop = true; clearTimeout(id); };
  }, [cart]);
  function copyCoupon(c) {
    try { navigator.clipboard?.writeText(c.code); } catch { /* clipboard may be blocked: the code is still filled in below */ }
    setCouponInput(c.code); setMsg(t("couponCopied", { code: c.code }));
  }

  // Cash on Delivery is the only payment method.
  async function resendOtp(id) {
    try { const r = await api.post(`/orders/${id}/resend-otp`); setMsg(tr(r.data.message)); } catch (e) { setMsg(apiError(e)); }
  }
  const problemText = p => p.text || t(p.key, { n: slotInfo.leadMinutes, from: hourLabel(slotInfo.openHour, locale), to: hourLabel(slotInfo.closeHour, locale) });
  // Show what is wrong right next to the thing to fix, scroll to it and put the keyboard focus there
  function showProblem(p) {
    const text = problemText(p);
    if (p.field === "cart") { setMsg(text); return; }
    setCheckoutError({ field: p.field, text });
    const el = p.field === "slot" ? slotPickerRef.current : (addrInputRef.current || addrBoxRef.current);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus?.({ preventScroll: true }); }
  }
  async function placeOrder(e) {
    e.preventDefault();
    setCheckoutError(null);
    const usingSaved = addressId !== "new";
    const input = { cartCount: cart.length, addressId, address, saved, slotId, slots, slotsReason };
    const first = checkoutProblem(input);
    if (first && first.field !== "slot") { showProblem(first); return; }
    setBusy(true);
    try {
      // Ask the server again, so a slot that just filled up or closed is caught before the order is sent
      const fresh = await loadSlots({ quiet: true });
      if (fresh?.gone) { showProblem({ field: "slot", text: fresh.gone }); return; }
      const problem = checkoutProblem({ ...input, ...(fresh ? { slots: fresh.list, slotsReason: fresh.reason } : {}) });
      if (problem) { showProblem(problem); return; }
      const body = { items: cartLines(), paymentMethod: "COD", deliverySlot: slotId };
      if (applied) body.couponCode = applied.code;
      if (pointsToUse > 0) body.redeemPoints = pointsToUse;
      if (usingSaved) body.addressId = addressId; else { body.address = address.trim(); if (pin) { body.lat = pin.lat; body.lng = pin.lng; } }
      const placed = await api.post("/orders", body);
      // Remember a typed address for next time (best effort: the order is already placed)
      if (!usingSaved && saveNew) {
        try { const r = await api.post("/auth/addresses", { label: newLabel, line: address.trim(), ...(pin ? { lat: pin.lat, lng: pin.lng } : {}) }); onUserChange({ ...user, addresses: r.data.addresses }); } catch { /* ignore */ }
      }
      setPin(null); setCart([]); setApplied(null); setCouponInput(""); setUsePoints(false); setSlotId(""); loadCoupons(); loadLoyalty(); setMsg(t("orderPlaced")); setFilters(f => ({ ...f })); /* refetch so stock counts are current */ await reloadOrders(); setTab("orders");
      setReceiptId(placed.data.order._id); // show the receipt right away
    } catch (err) {
      // The server names the field that is wrong, so the message appears where the customer can fix it
      const field = err.response?.data?.field;
      if (field === "slot") { setSlotId(""); loadSlots({ quiet: true }); showProblem({ field: "slot", text: apiError(err) }); }
      else if (field === "address") showProblem({ field: "address", text: apiError(err) });
      else setMsg(apiError(err));
    } finally { setBusy(false); }
  }

  async function reorder(order) {
    try {
      const r = await api.get(`/orders/${order._id}/reorder`);
      let added = 0, skipped = false;
      for (const it of r.data.items) {
        if (!it.product) { skipped = true; continue; }
        const p = it.product;
        setCart(prev => {
          const existing = prev.find(c => c.productId === p._id);
          const qty = Math.min(p.stock, MAX_QTY, (existing?.quantity || 0) + it.quantity);
          const entry = cartEntry(p, qty);
          return existing ? prev.map(c => c.productId === p._id ? entry : c) : [...prev, entry];
        });
        added++;
      }
      if (r.data.address) {
        const match = saved.find(a => a.line === r.data.address);
        if (match) setAddressId(match.id); else { setAddressId("new"); setAddress(r.data.address); }
      }
      if (!added) { setMsg(t("reorderNone")); return; }
      setMsg(t("reorderAdded", { n: added }) + (skipped ? " " + t("reorderSkipped") : ""));
      setTab("cart");
    } catch (e) { setMsg(apiError(e)); }
  }

  const lastOrder = orders.find(o => o.status !== "cancelled"); // newest first
  const catLabel = c => (t("cat_" + c) !== "cat_" + c ? t("cat_" + c) : c);
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  // Compact quick-commerce card: price pill, name, shop, and an ADD button that turns into a stepper
  // "Notify me when it is back in stock" (the server tells the customer through the bell, and by SMS / e-mail when allowed)
  useEffect(() => { api.get("/stock-alerts/mine").then(r => setAlertIds(r.data.ids || [])).catch(() => {}); }, []);
  async function toggleAlert(p) {
    const on = alertIds.includes(p._id);
    try {
      if (on) { await api.delete(`/stock-alerts/${p._id}`); setAlertIds(x => x.filter(i => i !== p._id)); setMsg(t("notifyOff")); }
      else { await api.post("/stock-alerts", { productId: p._id }); setAlertIds(x => [...x, p._id]); setMsg(t("notifySet", { name: pname(p, lang) })); }
    } catch (e) { setMsg(apiError(e)); setFilters(f => ({ ...f })); /* it may have just come back: refresh */ }
  }

  // "Tell me if the price drops": the price on screen now becomes the price to beat (the bell, SMS / e-mail follow the customer's settings)
  useEffect(() => { api.get("/price-alerts/mine").then(r => setPriceIds(r.data.ids || [])).catch(() => {}); }, []);
  async function togglePriceAlert(p) {
    const on = priceIds.includes(p._id);
    try {
      if (on) { await api.delete(`/price-alerts/${p._id}`); setPriceIds(x => x.filter(i => i !== p._id)); setMsg(t("priceWatchOff")); }
      else { await api.post("/price-alerts", { productId: p._id }); setPriceIds(x => [...x, p._id]); setMsg(t("priceWatchSet", { name: pname(p, lang), price: fmtNum(p.price) })); }
    } catch (e) { setMsg(apiError(e)); }
  }

  function ProductCard({ p: first, solo = false }) {
    // Sizes of the same item are one card with size chips
    const sibs = !solo && first.groupId ? (groupMap.get(String(first.groupId)) || [first]) : [first]; // deal rows show the exact product (size) that is on offer
    const p = sibs.length > 1 ? (sibs.find(x => x._id === sizePick[first.groupId]) || sibs.find(x => inCartQty(x._id) > 0) || sibs.find(x => x.stock > 0) || first) : first;
    const step = stepOf(p);
    const out = p.stock <= 0;
    const qty = inCartQty(p._id);
    const maxQty = Math.min(p.stock, MAX_QTY);
    const wished = wishIds.includes(p._id);
    const onSale = p.mrp > p.price;
    const off = onSale ? Math.round((1 - p.price / p.mrp) * 100) : 0;
    return (
      <article className={`qcCard ${p.flash ? "isFlash" : ""}`}>
        <div className="qcImg">
          {off >= 1 && <span className="offBadge">{t("offPercent", { n: off })}</span>}
          <button className={`heart ${wished ? "on" : ""}`} aria-label={wished ? t("wishlistRemove") : t("wishlistAdd")} title={wished ? t("wishlistRemove") : t("wishlistAdd")} onClick={() => toggleWish(p)}>
            <Heart size={16} fill={wished ? "currentColor" : "none"} />
          </button>
          {p.image ? <img src={imageUrl(p.image)} alt={pname(p, lang)} /> : <div className="qcPlaceholder"><Package /></div>}
          {out ? <span className="qcOut">{t("outOfStock")}</span>
            : qty > 0 ? (
              <div className="qcStep">
                <button type="button" aria-label={t("qtyDec")} onClick={() => (qty <= step ? removeFromCart(p._id) : setCartQty(p._id, qty - step))}><Minus size={14} /></button>
                <span>{fmtNum(qty)}{p.soldByWeight ? ` ${p.unit}` : ""}</span>
                <button type="button" aria-label={t("qtyInc")} disabled={qty + step > maxQty} onClick={() => setCartQty(p._id, qty + step)}><Plus size={14} /></button>
              </div>
            ) : <button type="button" className="qcAdd" onClick={() => addToCart(p, step, true)}>{t("addShort")}</button>}
        </div>
        {(p.flash || p.dealOfDay || p.featured) && (
          <div className="promoTags">
            {p.flash && <span className="promoTag flash"><Zap size={10} /> <Countdown endsAt={p.flash.endsAt} skew={skew} onEnd={refreshDeals} /></span>}
            {p.dealOfDay && <span className="promoTag deal">☀️ {t("dealOfDayTag")}</span>}
            {p.featured && !p.dealOfDay && <span className="promoTag top">📌 {t("featuredTag")}</span>}
          </div>
        )}
        <div className="priceRow"><span className="pricePill">₹{p.price}{p.soldByWeight && <small> / {p.unit}</small>}</span>{onSale && <s className="mrp" title={t("oldPrice")}>₹{p.mrp}</s>}</div>
        <h3>{pname(p, lang)}</h3>
        {pnameAlt(p, lang) && <small className="altName">{pnameAlt(p, lang)}</small>}
        {sibs.length > 1 ? (
          <div className="sizeChips" role="group" aria-label={t("sizes")}>
            {sibs.map(x => <button type="button" key={x._id} className={`chip ${x._id === p._id ? "on" : ""} ${x.stock <= 0 ? "soldOut" : ""}`} onClick={() => setSizePick(m => ({ ...m, [first.groupId]: x._id }))}>{x.unit}</button>)}
          </div>
        ) : (!p.soldByWeight && p.unit && <small className="unitTag">{p.unit}</small>)}
        {p.soldByWeight && <small className="unitTag">{t("soldByWeightTag", { step: fmtNum(step), unit: p.unit })}</small>}
        {out && (alertIds.includes(p._id)
          ? <button type="button" className="notifyBtn on" title={t("notifyOff")} onClick={() => toggleAlert(p)}><BellRing size={14} /> {t("notifyOn")}</button>
          : <button type="button" className="notifyBtn" title={t("notifyHint")} onClick={() => toggleAlert(p)}><Bell size={14} /> {t("notifyMe")}</button>)}
        {!out && (priceIds.includes(p._id)
          ? <button type="button" className="priceWatchBtn on" title={t("priceWatchOff")} onClick={() => togglePriceAlert(p)}><BellRing size={12} /> {t("priceWatching")}</button>
          : <button type="button" className="priceWatchBtn" title={t("priceWatchHint")} onClick={() => togglePriceAlert(p)}><Bell size={12} /> {t("priceWatch")}</button>)}
        <FreshnessTag f={p.freshness} />
        <RatingChip avg={p.ratingAvg} count={p.ratingCount} onClick={() => setReviewsFor({ kind: "product", id: p._id, title: pname(p, lang) })} />
        <small className="qcShop">{p.vendor?.shopName || p.vendor?.name || t("localVendor")}</small>
        <button type="button" className="cmpBtn" onClick={() => setCompareId(p._id)}><Scale size={11} /> {t("compareBtn")}</button>
        {p.timesOrdered > 0 && <small className="qcAgain">↻ {t("orderedTimes", { n: p.timesOrdered })}</small>}
        {!out && p.stock <= 5 && <small className="qcLow">{t("onlyLeft", { n: fmtNum(p.stock) })}</small>}
        {catalogEstimate && !out && <small className="eta">🕒 {t("deliversIn", { n: catalogEstimate.minutes })}</small>}
      </article>
    );
  }

  // Sizes of one item (same groupId) across every list on screen, cheapest first
  const groupMap = useMemo(() => {
    const m = new Map(), seen = new Set();
    [...products, ...wishProducts, ...buyAgain].forEach(p => {
      if (!p.groupId || seen.has(p._id)) return;
      seen.add(p._id);
      const k = String(p.groupId); if (!m.has(k)) m.set(k, []); m.get(k).push(p);
    });
    m.forEach(v => v.sort((a, b) => a.price - b.price));
    return m;
  }, [products, wishProducts, buyAgain]);
  // One card per item: later sizes of a group are folded into the first one
  const oneEach = list => { const seen = new Set(); return list.filter(p => { if (!p.groupId) return true; const k = String(p.groupId); if (seen.has(k)) return false; seen.add(k); return true; }); };

  // Group the loaded products by category for the "shelf" rows (built-in order first, then custom ones)
  const shelves = useMemo(() => {
    const map = new Map();
    oneEach(products).forEach(p => { if (!map.has(p.category)) map.set(p.category, []); map.get(p.category).push(p); });
    const order = [...categories, ...[...map.keys()].filter(c => !categories.includes(c))];
    return order.filter(c => map.has(c)).map(c => ({ name: c, items: map.get(c) }));
  }, [products, categories]);
  // A vendor-uploaded category picture wins; otherwise use a product photo from that category
  const tileImage = (name, items) => catImages[name] || items.find(p => p.image)?.image;
  const pickCategory = c => { setFilters({ ...DEFAULT_FILTERS, category: c }); window.scrollTo({ top: 0, behavior: "smooth" }); };

  // Deal rows never repeat a product that is already in a row above it
  const topPicks = deals.featured.filter(p => !p.flash && !p.dealOfDay);
  const dealsRow = deals.deals.filter(p => !p.dealOfDay);
  const hasDeals = deals.flash.length > 0 || deals.dealOfDay.length > 0 || deals.deals.length > 0;

  const addrLabel = a => ({ Home: t("labelHome"), Work: t("labelWork"), Other: t("labelOther") }[a.label] || a.label);
  const checkoutHint = checkoutProblem({ cartCount: cart.length, addressId, address, saved, slotId, slots, slotsReason });
  const selectedSlot = slots.find(x => x.id === slotId);
  const checkedFor = addressId === "new" ? t("newAddress") : (saved.find(a => a.id === addressId) ? addrLabel(saved.find(a => a.id === addressId)) : "");

  const tabs = [["shop", t("tabShop")], ["wishlist", `${t("tabWishlist")} (${wishIds.length})`], ["cart", `${t("tabCart")} (${cartCount})`], ["orders", t("tabOrders")], ["returns", t("rtTab")], ["issues", t("isTab")], ["chat", `${t("chatTab")}${chatUnread ? ` (${chatUnread})` : ""}`]];

  return (
    <>
      {tab === "shop" && (
        <AdBanner area={area} imageUrl={imageUrl} onOpen={ad => {
          setFilters(ad.kind === "product" && ad.product
            ? { ...DEFAULT_FILTERS, vendor: ad.shop.id, q: pname(ad.product, lang) }
            : { ...DEFAULT_FILTERS, vendor: ad.shop.id });
          setTimeout(() => window.scrollTo({ top: document.querySelector(".qcShopWrap")?.offsetTop ?? 0, behavior: "smooth" }), 50);
        }} />
      )}
      <div className="subTabs">{tabs.map(([id, label]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{id === "cart" && <ShoppingCart size={15} />} {label}</button>)}</div>

      {tab === "shop" && (
        <div className="qcShopWrap">
          <div className="qcSearchRow">
            <AreaPicker value={area} onChange={v => setArea(v)} savedPins={saved.map(a => (String(a.line || "").match(/\b\d{6}\b/) || [])[0]).filter(Boolean)} />
            <SearchBox userId={user.id} area={area} value={filters.q} categories={categories} catLabel={catLabel} catEmoji={catEmoji} imageUrl={imageUrl}
              onType={v => setFilters(f => ({ ...f, q: v }))}
              onSubmit={commitSearch}
              onTerm={runSearch}
              onProduct={p => runSearch(pname(p, lang))}
              onCategory={c => { setFilters({ ...DEFAULT_FILTERS, category: c }); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              onShop={sh => { setFilters({ ...DEFAULT_FILTERS, vendor: sh.id }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            <button className={`outline small ${showFilters ? "on" : ""}`} onClick={() => setShowFilters(v => !v)}><SlidersHorizontal size={15} /> {t("filtersBtn")}</button>
          </div>
          {showFilters && (
            <div className="filterBar">
              <input className="priceInput" type="number" min="0" placeholder={t("minPrice")} value={filters.minPrice} onChange={e => setFilters({ ...filters, minPrice: e.target.value })} />
              <input className="priceInput" type="number" min="0" placeholder={t("maxPrice")} value={filters.maxPrice} onChange={e => setFilters({ ...filters, maxPrice: e.target.value })} />
              <select aria-label={t("sortBy")} value={filters.sort} onChange={e => setFilters({ ...filters, sort: e.target.value })}>
                <option value="new">{t("sortNew")}</option><option value="priceAsc">{t("sortPriceAsc")}</option><option value="priceDesc">{t("sortPriceDesc")}</option>
              </select>
              <label className="check"><input type="checkbox" checked={filters.inStock} onChange={e => setFilters({ ...filters, inStock: e.target.checked })} /> {t("inStockOnly")}</label>
              <label className="check"><input type="checkbox" checked={filters.onSale} onChange={e => setFilters({ ...filters, onSale: e.target.checked })} /> {t("onOfferOnly")}</label>
              {filtersActive && <button className="outline small" onClick={() => setFilters(DEFAULT_FILTERS)}>{t("clearFilters")}</button>}
            </div>
          )}

          {coupons.length > 0 && (
            <section className="offersWrap" aria-label={t("offersTitle")}>
              <div className="qcHead"><h2>{t("offersTitle")}</h2><small className="muted">{t("offersHint")}</small></div>
              <div className="offersScroller">
                {coupons.map(c => c.banner ? (
                  <button type="button" key={c._id} className={`couponBanner ${applied?.code === c.code ? "applied" : ""}`} onClick={() => copyCoupon(c)}
                    aria-label={`${c.code} · ${couponTitle(c, t)}`}>
                    <span className="cbImg"><img src={imageUrl(c.banner)} alt="" loading="lazy" /></span>
                    <span className="cbBar"><b>{c.code}</b><span>{couponTitle(c, t)}</span><em>{applied?.code === c.code ? t("couponApplyTag") : t("couponTapToUse")}</em></span>
                  </button>
                ) : (
                  <button type="button" key={c._id} className={`couponCard ${applied?.code === c.code ? "applied" : ""}`} onClick={() => copyCoupon(c)}>
                    <span className="cpCode">{c.code}</span>
                    <span className="cpOff">{couponTitle(c, t)}</span>
                    {c.description && <small>{c.description}</small>}
                    <small>{[c.minOrder > 0 ? t("couponMinOrderShort", { n: c.minOrder }) : "", c.shop ? t("couponShopOnly", { shop: c.shop }) : t("couponPlatformShort"), c.expiresAt ? t("couponValidTill", { date: new Date(c.expiresAt).toLocaleDateString(locale, { day: "numeric", month: "short" }) }) : ""].filter(Boolean).join(" · ")}</small>
                    <span className="cpTap">{t("couponTapToUse")}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <nav className="catTabs" aria-label={t("category")}>
            <button className={filters.category === "all" && !filters.onSale ? "active" : ""} onClick={() => setFilters({ ...filters, category: "all", subcategory: "", onSale: false })}><span>🏠</span>{t("allShort")}</button>
            {(hasDeals || filters.onSale) && <button className={filters.category === "all" && filters.onSale ? "active" : ""} onClick={() => setFilters({ ...DEFAULT_FILTERS, onSale: true })}><span>🔥</span>{t("dealsTitle")}</button>}
            {categories.map(c => <button key={c} className={filters.category === c ? "active" : ""} onClick={() => setFilters({ ...filters, category: c, subcategory: "" })}><span>{catEmoji(c)}</span>{catLabel(c)}</button>)}
          </nav>
          {filters.category !== "all" && subOptions.length > 0 && (
            <div className="subChips" role="group" aria-label={t("subCategory")}>
              <button className={!filters.subcategory ? "active" : ""} onClick={() => setFilters({ ...filters, subcategory: "" })}>{t("allShort")}</button>
              {subOptions.map(s => <button key={s.name} className={filters.subcategory === s.name ? "active" : ""} onClick={() => setFilters({ ...filters, subcategory: s.name })}>{subLabel(s.name)} <small>{s.count}</small></button>)}
            </div>
          )}

          {!filtersActive && (
            <>
              {deals.flash.length > 0 && (
                <section className="shelf flashShelf" aria-label={t("flashTitle")}>
                  <div className="qcHead">
                    <div><h2><Zap size={18} className="zapIcon" /> {t("flashTitle")}</h2><small className="muted">{t("flashHint")}</small></div>
                    <span className="flashEnds">{t("endsIn")} <Countdown endsAt={deals.flash[0].flash.endsAt} skew={skew} onEnd={refreshDeals} /></span>
                  </div>
                  <ShelfRow>{deals.flash.map(p => <React.Fragment key={p._id}>{ProductCard({ p, solo: true })}</React.Fragment>)}</ShelfRow>
                </section>
              )}
              {deals.dealOfDay.length > 0 && (
                <section className="shelf dotdShelf" aria-label={t("dealOfDayTitle")}>
                  <div className="qcHead">
                    <div><h2>☀️ {t("dealOfDayTitle")}</h2><small className="muted">{t("dealOfDayHint")}</small></div>
                    {deals.dealEndsAt && <span className="flashEnds">{t("endsIn")} <Countdown endsAt={deals.dealEndsAt} skew={skew} onEnd={refreshDeals} /></span>}
                  </div>
                  <ShelfRow>{deals.dealOfDay.map(p => <React.Fragment key={p._id}>{ProductCard({ p, solo: true })}</React.Fragment>)}</ShelfRow>
                </section>
              )}
              {topPicks.length > 0 && (
                <section className="shelf" aria-label={t("topPicksTitle")}>
                  <div className="qcHead"><div><h2>📌 {t("topPicksTitle")}</h2><small className="muted">{t("topPicksHint")}</small></div></div>
                  <ShelfRow>{topPicks.map(p => <React.Fragment key={p._id}>{ProductCard({ p, solo: true })}</React.Fragment>)}</ShelfRow>
                </section>
              )}
              {dealsRow.length > 0 && (
                <section className="shelf" aria-label={t("dealsTitle")}>
                  <div className="qcHead">
                    <div><h2>🔥 {t("dealsTitle")}</h2><small className="muted">{t("dealsHint")}</small></div>
                    <button className="seeAll" onClick={() => { setFilters({ ...DEFAULT_FILTERS, onSale: true }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{t("seeAll")} <ChevronRight size={14} /></button>
                  </div>
                  <ShelfRow>{dealsRow.map(p => <React.Fragment key={p._id}>{ProductCard({ p, solo: true })}</React.Fragment>)}</ShelfRow>
                </section>
              )}
            </>
          )}

          {!filtersActive && buyAgain.length > 0 && (
            <section className="shelf buyAgain">
              <div className="qcHead">
                <div><h2>{t("buyAgainTitle")}</h2><small className="muted">{t("buyAgainHint")}</small></div>
                {lastOrder && <button type="button" className="outline small" onClick={() => reorder(lastOrder)}><RotateCcw size={14} /> {t("repeatLastOrder")}</button>}
              </div>
              <ShelfRow>{oneEach(buyAgain).map(p => <React.Fragment key={p._id}>{ProductCard({ p })}</React.Fragment>)}</ShelfRow>
            </section>
          )}

          {!filtersActive && (
            <section className="qcBanner">
              <div>
                <h2>{t("bannerTitle")}</h2>
                <p>{t("bannerText")}</p>
                <button className="darkBtn" onClick={() => document.getElementById("shopCats")?.scrollIntoView({ behavior: "smooth" })}>{t("orderNow")} <ChevronRight size={16} /></button>
              </div>
              <div className="bannerArt" aria-hidden="true">🥬 🍅 🥛 🍞</div>
            </section>
          )}

          {!filtersActive && shops.length > 0 && (
            <section className="shopsRow">
              <div className="qcHead"><h2>{t("shopsTitle")}</h2><small className="muted">{t("shopsHint")}</small></div>
              <div className="shopScroller">
                {shops.map(sh => <ShopCard key={sh.id} shop={sh} imageUrl={imageUrl} onClick={() => { setFilters({ ...DEFAULT_FILTERS, vendor: sh.id }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}
              </div>
            </section>
          )}

          {filtersActive ? (
            <>
              <div className="qcHead"><h2>{filters.vendor ? t("shopProductsFrom", { name: shops.find(sh => sh.id === filters.vendor)?.name || "" }) : filters.category !== "all" ? catLabel(filters.category) : filters.onSale && !filters.q.trim() ? t("dealsTitle") : t("searchResults")} <small>({products.length})</small></h2>
                <span className="qcHeadBtns">
                  {filters.vendor && (() => { const sh = shops.find(x => x.id === filters.vendor); return sh ? <><RatingChip avg={sh.ratingAvg} count={sh.ratingCount} onClick={() => setReviewsFor({ kind: "shop", id: sh.id, title: sh.name })} /> <button type="button" className="outline small shopChatBtn" onClick={() => { setChatStart({ vendorId: sh.id }); setTab("chat"); window.scrollTo({ top: 0, behavior: "smooth" }); }}><MessageCircle size={14} /> {t("chatWithShop")}</button></> : null; })()}
                  <button className="seeAll" onClick={() => setFilters(DEFAULT_FILTERS)}>{t("clearFilters")}</button>
                </span></div>
              {products.length === 0 && <p className="muted">{t("noResults")}</p>}
              <div className="qcGrid">{oneEach(products).map(p => <React.Fragment key={p._id}>{ProductCard({ p })}</React.Fragment>)}</div>
            </>
          ) : (
            <>
              {products.length === 0 && (area
                ? <div className="areaEmpty"><MapPin size={22} /><p>{t("areaNone", { area })}</p><button type="button" className="outline small" onClick={() => setArea("")}>{t("areaShowAll")}</button></div>
                : <p className="muted">{t("noProducts")}</p>)}
              {shelves.length > 0 && (
                <>
                  <div className="qcHead" id="shopCats"><h2>{t("shopByCategory")}</h2></div>
                  <div className="catTiles">
                    {shelves.map(c => (
                      <button key={c.name} className="catTile" onClick={() => pickCategory(c.name)}>
                        <span className="tileImg">{tileImage(c.name, c.items) ? <img src={imageUrl(tileImage(c.name, c.items))} alt="" /> : <span className="tileEmoji">{catEmoji(c.name)}</span>}</span>
                        <b>{catLabel(c.name)}</b>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {shelves.map(c => (
                <section key={c.name} className="shelf">
                  <div className="qcHead"><h2>{catLabel(c.name)}</h2><button className="seeAll" onClick={() => pickCategory(c.name)}>{t("seeAll")} <ChevronRight size={14} /></button></div>
                  <ShelfRow>{c.items.map(p => <React.Fragment key={p._id}>{ProductCard({ p })}</React.Fragment>)}</ShelfRow>
                </section>
              ))}
            </>
          )}
        </div>
      )}

      {tab === "wishlist" && (
        wishProducts.length === 0 ? <p className="muted">{t("wishlistEmpty")}</p>
          : <div className="qcGrid">{oneEach(wishProducts).map(p => <React.Fragment key={p._id}>{ProductCard({ p })}</React.Fragment>)}</div>
      )}

      {tab === "cart" && (
        cart.length === 0 ? <p className="muted">{t("cartEmpty")}</p> : (
          <form className="cartWrap" onSubmit={placeOrder} noValidate>
            <section className="panel">
              <h2>{t("cartTitle")}</h2>
              {cart.map(c => (
                <div className="cartRow" key={c.productId}>
                  {c.image ? <img src={imageUrl(c.image)} alt="" /> : <div className="thumb"><Package size={18} /></div>}
                  <div className="cartInfo"><b>{pname(c, lang)}{c.unit && !c.soldByWeight ? ` (${c.unit})` : ""}</b><small>{c.vendorName}</small><small>₹{c.price}{c.soldByWeight ? ` / ${c.unit}` : ""}{c.mrp > c.price && <s className="mrp">₹{c.mrp}</s>}</small>{c.flashEndsAt && <small className="flashLeft"><Zap size={11} /> {t("cartFlashEnds")} <Countdown endsAt={c.flashEndsAt} skew={skew} onEnd={() => setTimeout(() => setCart(prev => [...prev]), 1200)} /></small>}</div>
                  <QtyStepper value={c.quantity} step={c.step || 1} unit={c.soldByWeight ? c.unit : ""} max={Math.min(c.stock, MAX_QTY)} onChange={q => setCartQty(c.productId, q)} />
                  <strong>₹{(c.price * c.quantity).toFixed(2)}</strong>
                  <button type="button" className="iconBtn" aria-label={t("remove")} title={t("remove")} onClick={() => removeFromCart(c.productId)}><Trash2 size={16} /></button>
                </div>
              ))}
            </section>
            <section className="panel summary">
              <div className="checkoutItem"><span>{t("subtotal")} ({cartCount} {t("items")})</span><strong>₹{subtotal.toFixed(2)}</strong></div>
              <div className="couponBox">
                {applied ? (
                  <div className="couponApplied">
                    <span>🎟️ {t("couponApplied", { code: applied.code })}<small>{t("couponYouSave", { n: discount.toFixed(2) })}</small></span>
                    <button type="button" className="outline small" onClick={() => setApplied(null)}>{t("couponRemove")}</button>
                  </div>
                ) : (
                  <>
                    <small>{t("couponHave")}</small>
                    <div className="inlineBtns">
                      <input value={couponInput} maxLength={20} placeholder={t("couponEnter")} aria-label={t("couponEnter")} onChange={e => setCouponInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }} />
                      <button type="button" className="outline small" disabled={couponBusy || !couponInput.trim()} onClick={() => applyCoupon()}>{t("couponApply")}</button>
                    </div>
                    {coupons.filter(c => !c.vendorId || cart.some(x => x.vendorId === c.vendorId)).length > 0 && (
                      <div className="couponChips">
                        {coupons.filter(c => !c.vendorId || cart.some(x => x.vendorId === c.vendorId)).slice(0, 6).map(c => (
                          <button type="button" key={c._id} className="chip" title={couponTitle(c, t)} onClick={() => applyCoupon(c.code)}>{c.code}</button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
              {applied && <div className="checkoutItem discountLine"><span>{t("couponDiscountLine")} ({applied.code})</span><strong>−₹{discount.toFixed(2)}</strong></div>}
              {rule?.enabled && (
                <div className="pointsBox">
                  <b>⭐ {t("pointsTitle")}</b>
                  <small>{t("pointsBalance", { n: loyalty.balance })} · {t("pointsWorth", { v: (loyalty.balance * rule.pointValue).toFixed(2).replace(/\.00$/, "") })}</small>
                  {maxPoints > 0 ? (
                    <label className="check">
                      <input type="checkbox" checked={usePoints} onChange={e => setUsePoints(e.target.checked)} /> {t("pointsUseLine", { n: maxPoints, v: (maxPoints * rule.pointValue).toFixed(2).replace(/\.00$/, "") })}
                    </label>
                  ) : <small className="muted">{loyalty.balance > 0 ? t("pointsUseHint", { p: rule.maxRedeemPercent }) : t("pointsNone")}</small>}
                  {maxPoints > 0 && <small className="muted">{t("pointsUseHint", { p: rule.maxRedeemPercent })}</small>}
                  {willEarn > 0 && <small className="pointsEarn">{t("pointsWillEarn", { n: willEarn })}</small>}
                </div>
              )}
              {pointsToUse > 0 && <div className="checkoutItem discountLine"><span>{t("pointsDiscountLine")} ({pointsToUse})</span><strong>−₹{pointsDiscount.toFixed(2)}</strong></div>}
              {quote && (
                <div className="checkoutItem feeLine"><span>{t("deliveryFee")}</span><strong>{deliveryFee > 0 ? `₹${deliveryFee.toFixed(2)}` : t("freeDelivery")}</strong></div>
              )}
              {quote && quote.amountToFreeDelivery > 0 && <small className="freeHint">🚚 {t("addForFree", { n: quote.amountToFreeDelivery.toFixed(0) })}</small>}
              <div ref={slotPickerRef} tabIndex={-1} className={`slotPicker ${checkoutError?.field === "slot" ? "invalid" : ""}`} aria-describedby={checkoutError?.field === "slot" ? "slot-msg" : undefined}>
                <b>🕒 {t("slotTitle")} <span className="req" aria-hidden="true">*</span></b>
                {slotsLoading && <small className="muted" role="status">{t("slotsChecking")}</small>}
                {!slotsLoading && slotsLoaded && slots.length === 0 && <small className="slotNote">{t(slotsReason === "full" ? "slotNoneFull" : "slotNoneClosed", { n: slotInfo.leadMinutes, from: hourLabel(slotInfo.openHour, locale), to: hourLabel(slotInfo.closeHour, locale) })}</small>}
                {[0, 1].map(d => {
                  const day = slots.filter(x => x.dayOffset === d);
                  if (!day.length) return null;
                  return (
                    <div key={d} className="slotDay">
                      <small>{d === 0 ? t("today") : t("tomorrow")}</small>
                      <div className="slotChips">
                        {day.map(x => (
                          <button type="button" key={x.id} disabled={x.full} aria-pressed={slotId === x.id} className={`chip ${slotId === x.id ? "on" : ""}`} onClick={() => setSlotId(x.id)}>
                            {slotLabel(x, locale)}{x.full ? ` · ${t("slotFull")}` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {!slotsLoading && slots.length > 0 && checkedFor && <small className="slotChecked">✓ {t("slotsCheckedFor", { where: checkedFor })}</small>}
                {slotNote && !slotId && checkoutError?.field !== "slot" && <small className="slotNote" role="status">{slotNote}</small>}
                {slotsLoaded && !slotId && slots.length > 0 && !slotNote && !checkoutError && <small className="slotHint">{t("slotRequiredHint")}</small>}
                {selectedSlot && <small className="slotChosen">✓ {t("slotChosenLine", { slot: slotText(selectedSlot) })}</small>}
                {checkoutError?.field === "slot" && <small className="fieldError" role="alert" id="slot-msg">{checkoutError.text}</small>}
              </div>
              <div className="addrPicker" ref={addrBoxRef} tabIndex={-1}>
                <small>{t("chooseAddress")}</small>
                {saved.map(a => (
                  <label key={a.id} className={`addrOption ${addressId === a.id ? "on" : ""}`}>
                    <input type="radio" name="addr" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                    <span><b>{{ Home: t("labelHome"), Work: t("labelWork"), Other: t("labelOther") }[a.label] || a.label}</b>{a.isDefault && <i className="defaultTag">{t("defaultTag")}</i>}<br />{a.line}</span>
                  </label>
                ))}
                <label className={`addrOption ${addressId === "new" ? "on" : ""}`}>
                  <input type="radio" name="addr" checked={addressId === "new"} onChange={() => setAddressId("new")} />
                  <span><b>{t("newAddress")}</b></span>
                </label>
                {addressId === "new" && (
                  <>
                    <input ref={addrInputRef} value={address} onChange={e => setAddress(e.target.value)} placeholder={t("deliveryAddressPh")} aria-label={t("deliveryAddress")} aria-invalid={checkoutError?.field === "address"} aria-describedby={checkoutError?.field === "address" ? "addr-msg" : undefined} />
                    <PinLocationButton pin={pin} onPin={setPin} />
                    <label className="check"><input type="checkbox" checked={saveNew} onChange={e => setSaveNew(e.target.checked)} /> {t("saveThisAddress")}</label>
                    {saveNew && (
                      <div className="chips">
                        {["Home", "Work", "Other"].map(l => <button type="button" key={l} className={`chip ${newLabel === l ? "on" : ""}`} onClick={() => setNewLabel(l)}>{{ Home: t("labelHome"), Work: t("labelWork"), Other: t("labelOther") }[l]}</button>)}
                      </div>
                    )}
                  </>
                )}
                {checkoutError?.field === "address" && <small className="fieldError" role="alert" id="addr-msg">{checkoutError.text}</small>}
                <button type="button" className="linkBtn" onClick={openProfile}>{t("manageAddresses")}</button>
              </div>
              <div className="payBox">
                <small>{t("paymentMethod")}</small>
                <label className="payOption"><input type="radio" checked readOnly /> <Banknote size={18} /> <b>{t("cod")}</b></label>
                <small className="muted">{t("codNote")}</small>
              </div>
              <div className="checkoutTotal"><span>{t("orderTotal")}</span><strong>₹{payable.toFixed(2)}</strong></div>
              {checkoutHint && checkoutHint.field !== "cart" && !checkoutError && (checkoutHint.field !== "slot" || slotsLoaded) && <small className="checkoutHint" aria-live="polite">ℹ️ {problemText(checkoutHint)}</small>}
              <button className="primary full" disabled={busy}>{busy ? t("pleaseWait") : t("placeOrderCod")}</button>
            </section>
          </form>
        )
      )}

      {tab === "orders" && rule?.enabled && (
        <section className="panel pointsPanel">
          <div className="pointsHead">
            <span><b>⭐ {t("pointsTitle")}</b> <strong>{t("pointsBalance", { n: loyalty.balance })}</strong> <small>({t("pointsWorth", { v: (loyalty.balance * rule.pointValue).toFixed(2).replace(/\.00$/, "") })})</small></span>
            <button type="button" className="linkBtn" onClick={() => setShowPointsLog(v => !v)}>{showPointsLog ? t("pointsHide") : t("pointsHistory")}</button>
          </div>
          <small className="muted">{t("pointsEarnHint", { n: rule.earnPer100 })}</small>
          {showPointsLog && (loyalty.history.length === 0 ? <small className="muted">{t("pointsHistoryEmpty")}</small> : (
            <ul className="pointsLog">
              {loyalty.history.map(h => (
                <li key={h._id}>
                  <span>{t("pt_" + h.type)}<small> · {new Date(h.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}</small></span>
                  <strong className={h.points > 0 ? "plus" : "minus"}>{h.points > 0 ? "+" : "−"}{Math.abs(h.points)}</strong>
                </li>
              ))}
            </ul>
          ))}
        </section>
      )}
      {tab === "orders" && <OrderList orders={orders} customer onResendOtp={resendOtp} onReorder={reorder} onCancel={onCancel} onRefund={onRefund} onReturn={setReturnOrder} onReport={setReportOrder} reviewed={reviewed} onRate={setRateOrder} />}
      {tab === "returns" && <ReturnsPanel role="customer" setMsg={setMsg} apiError={apiError} />}
      {tab === "issues" && <IssuesPanel role="customer" setMsg={setMsg} apiError={apiError} />}
      {tab === "chat" && <ChatPanel role="customer" shops={shops.map(s => ({ id: s.id, name: s.name }))} startWith={chatStart} onStartHandled={() => setChatStart(null)} onUnreadChange={setChatUnread} setMsg={setMsg} apiError={apiError} />}
      {reportOrder && <IssueReportModal order={reportOrder} onClose={() => setReportOrder(null)} onDone={() => { setReportOrder(null); setTab("issues"); }} setMsg={setMsg} apiError={apiError} />}
      {returnOrder && <ReturnRequestModal order={returnOrder} onClose={() => setReturnOrder(null)} onDone={() => { setReturnOrder(null); setTab("returns"); }} setMsg={setMsg} apiError={apiError} />}

      {rateOrder && <RateOrderModal order={rateOrder} reviewed={reviewed} onClose={() => setRateOrder(null)} onSaved={async () => { await loadReviewed(); setFilters(f => ({ ...f })); loadShops(); }} setMsg={setMsg} apiError={apiError} />}
      {compareId && <CompareModal productId={compareId} onClose={() => setCompareId(null)} onAdd={p => addToCart(p, stepOf(p), true)} inCartQty={inCartQty} imageUrl={imageUrl} setMsg={setMsg} apiError={apiError} />}
      {reviewsFor && <ReviewsModal {...reviewsFor} onClose={() => setReviewsFor(null)} setMsg={setMsg} apiError={apiError} />}

      {cartCount > 0 && tab !== "cart" && (
        <button className="cartBar" onClick={() => { setTab("cart"); window.scrollTo({ top: 0 }); }}>
          <span><ShoppingCart size={18} /> {cartCount} {t("items")} · ₹{payable.toFixed(2)}</span>
          <b>{t("viewCart")} <ChevronRight size={16} /></b>
        </button>
      )}
      {receiptId && <ReceiptModal orderId={receiptId} justPlaced onClose={() => setReceiptId(null)} />}
    </>
  );
}

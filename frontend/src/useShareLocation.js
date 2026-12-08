import { useEffect, useRef, useState } from "react";
import api from "./api";

// Shares the delivery partner's live position for the given order ids (accepted orders that are packed or out for delivery).
// One GPS watch serves all of them; the server gets an update every SEND_MS. Needs HTTPS (or localhost) and the
// browser's location permission, and the page has to stay open.
const SEND_MS = 8000;

export default function useShareLocation(orderIds, enabled) {
  const [state, setState] = useState("off"); // off | starting | sharing | denied | unsupported | error
  const [tracking, setTracking] = useState({}); // order id -> latest tracking (distance / ETA) from the server
  const pos = useRef(null);
  const ids = useRef(orderIds);
  ids.current = orderIds;
  const key = orderIds.join(",");

  useEffect(() => {
    if (!enabled || !orderIds.length) { setState("off"); return undefined; }
    if (!navigator.geolocation) { setState("unsupported"); return undefined; }
    setState("starting");
    const watch = navigator.geolocation.watchPosition(
      p => { pos.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }; },
      e => setState(e.code === 1 ? "denied" : "error"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    async function send() {
      const p = pos.current;
      if (!p) return;
      let ok = true;
      for (const id of ids.current) {
        try {
          const r = await api.post(`/orders/${id}/location`, p);
          setTracking(prev => ({ ...prev, [id]: r.data.tracking }));
        } catch { ok = false; }
      }
      setState(ok ? "sharing" : "error");
    }
    const timer = setInterval(send, SEND_MS);
    const first = setTimeout(send, 1500); // do not wait a full interval for the first update
    return () => { navigator.geolocation.clearWatch(watch); clearInterval(timer); clearTimeout(first); pos.current = null; };
  }, [enabled, key]);

  return { state, tracking };
}

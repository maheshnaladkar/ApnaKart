import { useEffect, useState } from "react";
import api from "./api";
// Number of chats with unread messages, for the badge on the Chat tab. Checks every 25 s while the page is visible.
export default function useChatUnread(refreshKey = "") {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => { if (document.hidden) return; api.get("/chat/unread").then(r => { if (alive) setN(r.data.unread || 0); }).catch(() => {}); };
    load();
    const h = setInterval(load, 25000);
    document.addEventListener("visibilitychange", load);
    return () => { alive = false; clearInterval(h); document.removeEventListener("visibilitychange", load); };
  }, [refreshKey]);
  return [n, setN];
}

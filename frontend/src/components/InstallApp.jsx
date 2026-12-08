import React, { useEffect, useRef, useState } from "react";
import { Download, X, Share, PlusSquare } from "lucide-react";
import { useLang } from "../i18n";

// "Install ApnaKart" prompt. Android and Windows (Chrome / Edge) get the one-tap install button;
// iPhone and iPad (Safari) cannot be asked from a page, so we show the two steps instead.
const KEY = "gd_install_hidden_until";
const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const hiddenNow = () => { try { return Number(localStorage.getItem(KEY) || 0) > Date.now(); } catch { return false; } };

export default function InstallApp() {
  const { t } = useLang();
  const [prompt, setPrompt] = useState(null);
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const ios = isIos();
  const promptRef = useRef(null);
  promptRef.current = prompt;

  useEffect(() => {
    if (isStandalone() || hiddenNow()) return undefined;
    const onPrompt = e => { e.preventDefault(); setPrompt(e); setShow(true); };
    const onInstalled = () => { setShow(false); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (ios) setShow(true); // Safari never fires beforeinstallprompt
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  // Footer "Download App" buttons ask for the install prompt again, even after it was dismissed
  useEffect(() => {
    const ask = async () => {
      if (isStandalone()) return;
      try { localStorage.removeItem(KEY); } catch { /* private mode */ }
      setShow(true);
      const p = promptRef.current;
      if (p) { p.prompt(); try { await p.userChoice; } catch { /* closed */ } setPrompt(null); setShow(false); }
      else if (ios) setHelp(true);
    };
    window.addEventListener("apnakart:install", ask);
    return () => window.removeEventListener("apnakart:install", ask);
  }, []);

  const hide = () => {
    setShow(false); setHelp(false);
    try { localStorage.setItem(KEY, String(Date.now() + 14 * 86400000)); } catch { /* private mode */ }
  };
  async function install() {
    if (prompt) {
      prompt.prompt();
      try { await prompt.userChoice; } catch { /* closed */ }
      setPrompt(null); setShow(false);
    } else setHelp(true);
  }
  if (!show) return null;

  return (
    <div className="installBar" role="dialog" aria-label={t("installTitle")}>
      <img src="/icons/icon-192.png" alt="" width="40" height="40" />
      <div className="installText">
        <b>{t("installTitle")}</b>
        {help && ios
          ? <small><Share size={12} /> {t("installIos1")} <PlusSquare size={12} /> {t("installIos2")}</small>
          : <small>{t("installText")}</small>}
      </div>
      {!help && <button className="primary small" onClick={install}><Download size={14} /> {t("installBtn")}</button>}
      <button className="installClose" onClick={hide} aria-label={t("installLater")}><X size={16} /></button>
    </div>
  );
}

import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { LanguageProvider } from "./i18n.js";
import "./style.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>
);

// Make the site installable and usable offline (production only, needs https or localhost)
if ("serviceWorker" in navigator && import.meta.env.PROD && !window.Capacitor) {
  window.addEventListener("load", () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    // A new version took over: reload once so the page and its files match
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloaded) { reloaded = true; window.location.reload(); }
    });
  });
}

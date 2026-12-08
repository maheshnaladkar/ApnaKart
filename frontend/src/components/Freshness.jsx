import React from "react";
import { useLang } from "../i18n";

// "12 Dec 2026" in the user's language, from a "YYYY-MM-DD" day (no time zone shifting)
export const dayText = (day, locale) => (day ? new Date(day + "T00:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");

// Freshness of a product as a short line, from the `freshness` object the API sends ({ state, date, daysLeft }).
// Returns { tone: "fresh" | "soon" | "bad", text } or null when the product has no expiry date.
export function freshInfo(t, locale, f) {
  if (!f || f.state === "none" || !f.date) return null;
  if (f.state === "expired") return { tone: "bad", text: f.daysLeft === -1 ? t("expExpiredYesterday") : t("expExpiredAgo", { n: Math.abs(f.daysLeft) }) };
  if (f.state === "nearing") return { tone: "soon", text: f.daysLeft === 0 ? t("expToday") : f.daysLeft === 1 ? t("expTomorrow") : t("expInDays", { n: f.daysLeft }) };
  return { tone: "fresh", text: t("expBestBefore", { date: dayText(f.date, locale) }) };
}

// Small tag for a product card / table cell. `full` adds the exact date after the "expires in" text.
export default function FreshnessTag({ f, full = false }) {
  const { t, locale } = useLang();
  const info = freshInfo(t, locale, f);
  if (!info) return null;
  const icon = info.tone === "fresh" ? "🌿" : info.tone === "soon" ? "⏳" : "⚠️";
  return <small className={`freshTag ${info.tone}`} title={t("expBestBefore", { date: dayText(f.date, locale) })}>{icon} {info.text}{full && info.tone !== "fresh" ? ` · ${dayText(f.date, locale)}` : ""}</small>;
}

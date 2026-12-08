// Site footer content. Edit here.
// `id` -> label key "ft_<id>". Give a link an `href` once its real page exists; until then it opens a short info card.
// action: "home" | "support" run built-in behaviour; "join" (with role) offers account sign-up.
export const FOOTER_COLUMNS = [
  [
    { id: "home", action: "home" },
    { id: "areas" },
    { id: "careers" },
    { id: "support", action: "support" },
    { id: "press" },
    { id: "blog" },
    { id: "recipes" },
    { id: "bestsellers" }
  ],
  [
    { id: "privacy" },
    { id: "terms" },
    { id: "disclosure" },
    { id: "sell", action: "join", role: "vendor" },
    { id: "deliver", action: "join", role: "delivery" },
    { id: "franchise" },
    { id: "investors" }
  ]
];

// Replace with your real profiles, or set to "" to hide an icon.
export const SOCIAL_LINKS = [
  { id: "instagram", label: "Instagram", url: import.meta.env.VITE_INSTAGRAM_URL || "https://www.instagram.com/" },
  { id: "x", label: "X", url: import.meta.env.VITE_X_URL || "https://x.com/" },
  { id: "facebook", label: "Facebook", url: import.meta.env.VITE_FACEBOOK_URL || "https://www.facebook.com/" },
  { id: "linkedin", label: "LinkedIn", url: import.meta.env.VITE_LINKEDIN_URL || "https://www.linkedin.com/" }
];

// Store listings. While these are empty the buttons offer the install-as-app prompt instead.
export const PLAY_STORE_URL = import.meta.env.VITE_PLAY_STORE_URL || "";
export const APP_STORE_URL = import.meta.env.VITE_APP_STORE_URL || "";
export const COMPANY_NAME = import.meta.env.VITE_COMPANY_NAME || "ApnaKart";
export const FSSAI_NO = import.meta.env.VITE_FSSAI_NO || "";

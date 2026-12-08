import axios from "axios";
// Production build: the API is on the same address as the site (/api), because the server also serves the built app.
// Development: same machine as the page, port 5000 (works for localhost and for a LAN address like 192.168.x.x).
// Set VITE_API_URL to point at an API hosted somewhere else.
export const API_URL=import.meta.env.VITE_API_URL||(import.meta.env.PROD?"/api":`http://${window.location.hostname}:5000/api`);
const api=axios.create({baseURL:API_URL});
api.interceptors.request.use(c=>{const t=localStorage.getItem("gd_token");if(t)c.headers.Authorization=`Bearer ${t}`;return c;});
// If the saved login has expired (or the account was disabled), clear it and return to the login screen
// instead of leaving the user stuck on a dashboard whose requests all fail.
const PUBLIC_AUTH=/^\/auth\/(login|register|forgot-password|reset-password)/;
api.interceptors.response.use(r=>r,err=>{
  const url=err.config?.url||"";
  if(err.response?.status===401&&localStorage.getItem("gd_token")&&!PUBLIC_AUTH.test(url)){
    const lang=localStorage.getItem("gd_lang");
    localStorage.clear();
    if(lang) localStorage.setItem("gd_lang",lang);
    window.location.reload();
  }
  return Promise.reject(err);
});
export default api;

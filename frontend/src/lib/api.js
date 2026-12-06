import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const ADMIN_PATH = process.env.REACT_APP_ADMIN_PATH;
export const LOGO_URL =
  "https://customer-assets-jt897jd0.emergentagent.net/job_e463c584-fae2-42e9-920b-b5c996427316/artifacts/bc97f03af70d6f54_ee087a65-72e0-4904-8d65-e916e3e7aaad%20-%20Mamta%20Pandey.jpeg";

export const api = axios.create({ baseURL: API, withCredentials: true, timeout: 30000 });

let csrfToken = "";
export const setCsrf = (t) => { csrfToken = t || ""; };
api.interceptors.request.use((cfg) => {
  if (csrfToken && cfg.method && cfg.method !== "get") cfg.headers["X-CSRF-Token"] = csrfToken;
  return cfg;
});

export const errMsg = (e, fallback = "Kuch gadbad ho gayi. Please try again.") => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (d && typeof d.message === "string") return d.message;
  if (e?.code === "ECONNABORTED") return "Network slow hai — please try again.";
  return fallback;
};

export const img = (id) => (id ? `${API}/media/${id}` : null);
export const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
export const shortId = (id) => (id || "").split("-")[0].toUpperCase();
export const uuid = () =>
  (window.crypto?.randomUUID ? window.crypto.randomUUID() :
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15);
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    }));

export const waLink = (num, text) =>
  num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : "https://instagram.com/vastra_couture_24";

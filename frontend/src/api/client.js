import axios from "axios";

const defaultBaseUrl = import.meta.env.DEV
  ? "/api"
  : "https://smartpark-api-4alf.onrender.com/api";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || defaultBaseUrl,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("smartpark_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config.url?.includes("/auth/login/")) {
      localStorage.removeItem("smartpark_token");
      localStorage.removeItem("smartpark_user");
      window.dispatchEvent(new Event("smartpark:logout"));
    }
    return Promise.reject(error);
  }
);

export default api;

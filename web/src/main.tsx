import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles/tokens.css";
import "./styles/app.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      config={{
        apiUrl: import.meta.env.VITE_API_URL,
        storage: window.sessionStorage,
        persistent: window.localStorage,
        href: window.location.href,
        replaceUrl: (url) => window.history.replaceState(null, "", url),
      }}
    />
  </StrictMode>,
);

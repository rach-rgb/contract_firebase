import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@/app/App";
import { installDebug } from "@/infra/debug";
import "./styles/index.css";

installDebug();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

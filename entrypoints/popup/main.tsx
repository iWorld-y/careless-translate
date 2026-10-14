import React from "react";
import { createRoot } from "react-dom/client";

import "./popup.css";

import App from "./App";

const container: HTMLElement | null = document.getElementById("root");

if (!container) {
  throw new Error("Popup root element was not found");
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

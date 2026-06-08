import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@ai-daily/theme/tokens.css";
import { SourcesPage } from "./pages/sources";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SourcesPage />
  </StrictMode>
);

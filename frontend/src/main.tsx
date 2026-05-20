<<<<<<< Updated upstream
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
=======
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
>>>>>>> Stashed changes
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
<<<<<<< Updated upstream
    <App />
    <Toaster position="top-right" richColors closeButton />
=======
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
>>>>>>> Stashed changes
  </StrictMode>,
);

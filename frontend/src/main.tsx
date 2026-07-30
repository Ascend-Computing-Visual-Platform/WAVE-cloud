import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemedToaster } from "@/components/ThemedToaster";
import { PRODUCT_NAME } from "@/brand";
import { logger } from "@/lib/logger";
import "@/i18n";
import "./index.css";
import App from "./App.tsx";

// 注册全局错误捕获 — 未捕获异常 / Promise rejection 自动上报
logger.installGlobalHandlers();
// 页面卸载前刷新日志队列
logger.installBeforeUnload();
document.title = PRODUCT_NAME;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      <ThemedToaster />
    </ThemeProvider>
  </StrictMode>,
);

/// <reference types="vitest/config" />
import path from "node:path";
import type { IncomingMessage } from "node:http";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from "vite";
import { isBackendOnlyRedirectHost } from "./src/lib/proxyRedirect";

/** 307 若指向 Docker 服务名 api:5000，浏览器无法解析；改写为相对路径走 Vite 代理 */
function rewriteDockerRedirectLocation(proxyRes: IncomingMessage): void {
  const code = proxyRes.statusCode ?? 0;
  if (code !== 301 && code !== 302 && code !== 307 && code !== 308) return;
  const raw: string | string[] | undefined = proxyRes.headers.location;
  if (!raw) return;
  const locations: string[] = Array.isArray(raw) ? raw : [raw];
  const rewritten: string[] = locations.map((loc: string) => {
    try {
      const u = new URL(loc);
      if (isBackendOnlyRedirectHost(u.hostname)) {
        return `${u.pathname}${u.search}${u.hash}`;
      }
    } catch {
      /* 已是相对路径 */
    }
    return loc;
  });
  proxyRes.headers.location = rewritten.length === 1 ? rewritten[0] : (rewritten as unknown as string);
}

function apiDevProxy(target: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on("proxyRes", rewriteDockerRedirectLocation);
    },
  };
}

/** 在 Vite 注入的 Tailwind 样式之后加载 FA，避免 @import 被 CSS 规范丢弃 */
function fontAwesomeStylesheet(): Plugin {
  return {
    name: "inject-fontawesome",
    transformIndexHtml: {
      order: "post",
      handler() {
        return [
          {
            tag: "link",
            attrs: {
              rel: "stylesheet",
              href: "/fontawesome/all.min.css",
            },
            injectTo: "head",
          },
        ];
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const envDir = path.resolve(__dirname, "..");
  const env = loadEnv(mode, envDir, "");
  const apiTarget = env.VITE_DEV_PROXY_TARGET ?? "http://api:5000";

  return {
    envDir,
    cacheDir: path.resolve(__dirname, "node_modules/.vite"),
    plugins: [react(), tailwindcss(), fontAwesomeStylesheet()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    server: {
      // Docker / 局域网用非 localhost Host 访问时，避免 Vite 拦截导致脚本加载失败（白屏）
      host: true,
      strictPort: true,
      port: 5173,
      allowedHosts: true,
      // envDir 在仓库根目录，开发时允许解析到上级路径（与 monorepo 场景一致）
      fs: {
        allow: [path.resolve(__dirname, "..")],
      },
      proxy: {
        "/health": apiDevProxy(apiTarget),
        "/api": apiDevProxy(apiTarget),
        "/socket.io": {
          ...apiDevProxy(apiTarget),
          ws: true,
          rewriteWsOrigin: true,
        },
      },
    },
    // 减少 dev server 内存占用
    css: {
      devSourcemap: false,
    },
    build: {
      sourcemap: false,
      minify: process.env.CI === 'true' ? false : 'esbuild',
    },
    test: {
      environment: "jsdom",
      pool: "threads",
      setupFiles: ["./tests/setup.ts"],
      include: ["tests/**/*.test.{ts,tsx}"],
      esbuild: {
        jsx: "automatic",
      },
      coverage: {
        provider: "v8",
        include: [
          "src/lib/tierUpgradeStore.ts",
          "src/lib/persistedState.ts",
          "src/lib/theme.ts",
          "src/lib/formatRelativeTime.ts",
          "src/lib/utils.ts",
          "src/lib/workflowSnapshot.ts",
          "src/lib/workflowAdapter.ts",
          "src/lib/workflowEditorJson.ts",
          "src/api/client.ts",
          "src/components/shell/shellNavConfig.ts",
          "src/components/shell/shellNavLinkClass.ts",
          "src/pages/Deploy/deployConfig.ts",
          "src/pages/WorkspaceSettings/planBillingConstants.ts",
          "src/pages/WorkspaceSettings/membersConstants.ts",
        ],
        exclude: ["src/**/*.d.ts", "src/mocks/**"],
        thresholds: {
          statements: 60,
          branches: 50,
          functions: 50,
          lines: 70,
        },
      },
    },
  };
});

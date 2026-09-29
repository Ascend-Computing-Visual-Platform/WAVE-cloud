import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/dom";

// 默认的 1000ms 异步等待对"渲染整个 <App />"的用例太紧：在覆盖率插桩或多任务负载下，
// 首次渲染 + 登录跳转后的第二屏可能超过 1s，于是 findBy* 偶发超时。实测 LoginFlow 的
// "配置 MCP" 断言在整套 coverage 运行下约 1/10 概率假失败（见仓库 issue #193）。
// 统一放宽到 3000ms —— 仍低于 vitest 默认的 5000ms testTimeout，真出问题时依旧会失败，
// 只是不再因为渲染慢而假失败。
configure({ asyncUtilTimeout: 3000 });

// jsdom 在某些环境下不暴露真正的 Storage 实例，
// 手动提供一个内存 polyfill 保证测试可靠运行。
if (typeof globalThis.localStorage === "undefined" || typeof globalThis.localStorage.getItem !== "function") {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
  };
}

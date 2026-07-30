/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE: string;
  readonly VITE_SOCKET_URL: string;
  readonly VITE_USE_MOCK: string;
  readonly VITE_DEV_PROXY_TARGET: string;
  readonly VITE_WAVE_EDITION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

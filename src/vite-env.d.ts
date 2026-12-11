/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_FAMILY_AUTH_API_URL?: string;
  readonly VITE_MUSIC_SYNC_URL?: string;
  readonly VITE_REDDIT_WORKER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

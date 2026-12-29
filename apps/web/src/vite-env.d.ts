/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TG_API_ID?: string;
  readonly VITE_TG_API_HASH?: string;
  // Read with a dot, never ['...']: that would compile every VITE_ value into the bundle.
  readonly VITE_SHARE_NUMBERS?: string;
  readonly VITE_STATS_ORIGIN?: string;
  readonly VITE_KEEP_MESSAGES?: string;
}

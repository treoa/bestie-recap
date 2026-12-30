/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TG_API_ID?: string;
  readonly VITE_TG_API_HASH?: string;
  // Access as import.meta.env.NAME, not ['...'], or every VITE_ value gets bundled.
  readonly VITE_SHARE_NUMBERS?: string;
  readonly VITE_STATS_ORIGIN?: string;
  readonly VITE_KEEP_MESSAGES?: string;
}

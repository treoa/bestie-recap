// Both values come from my.telegram.org through apps/web/.env.local and are compiled into
// the bundle, where anyone can read them. They identify the app, not the user.
export const apiId = Number(import.meta.env.VITE_TG_API_ID);
export const apiHash: string = import.meta.env.VITE_TG_API_HASH ?? '';

export const configured =
  import.meta.env.MODE === 'fake' || (Number.isInteger(apiId) && apiId > 0 && apiHash !== '');

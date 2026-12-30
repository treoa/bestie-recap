// Shared by the page and the Worker.

/** The longest locked recap the server takes, in characters. A full year is well under it. */
export const MAX_SEALED = 32 * 1024;

/** A piece of a copy's messages, in characters: the database holds under 2 MB in a row. */
export const PART = 250_000;
/** About 6 MB of packed messages, far more than a year of most chats. */
export const MAX_PARTS = 33;

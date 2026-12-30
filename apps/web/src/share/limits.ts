// Shared by the web app and the Worker.

/** Maximum size of an encrypted recap, in characters. A full year is well under this. */
export const MAX_SEALED = 32 * 1024;

/** Size of one chunk of messages, in characters. D1 rows are limited to about 2 MB. */
export const PART = 250_000;
/** About 6 MB of compressed messages, much more than a year of most chats. */
export const MAX_PARTS = 33;

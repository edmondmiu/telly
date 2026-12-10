// Site-wide constants. Edit here, nowhere else.
export const TAKEDOWN_EMAIL = "dunwannagrowup@protonmail.com";
export const SOURCE_URL = "https://github.com/edmondmiu/telly"; // set to the public repo URL when there is one
export const IDENT_GAP = 4; // seconds of ident card between items
export const STALL_SECONDS = 15; // once playing, no progress for this long counts as a failure
export const START_SECONDS = 45; // time allowed to load and seek before the first frame (archive.org can take 10 s+)
export const MAX_FAILURES = 3; // then the test card and a slow retry
export const RETRY_SECONDS = 60;
export const MIN_REMAINING = 10; // under this many seconds left, wait for next item

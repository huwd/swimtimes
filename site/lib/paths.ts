/** Prefixes a root-relative path with the site's base path, such as `/swimtimes` on GitHub Pages. */
export const withBase = (path: string): string => `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`;

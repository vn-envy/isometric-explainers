/** The brand, from brand.json (tools/build.mjs puts it on the page as window.__BRAND): the end card's name and
 *  tagline, and the long cut's title-card eyebrow. Every field is optional. */
export const BRAND: { name: string; tagline: string; eyebrow: string } = {
  name: '', tagline: '', eyebrow: 'HOW IT WORKS', ...(((globalThis as any).__BRAND) || {}),
};

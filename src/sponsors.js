// Sponsors shown on the landing page and the leaderboard. Edit this file to
// add one; empty slots show "Your brand here" until they're filled.
//
// Each sponsor: { name, tagline, url, logo }
//   logo: a file in public/sponsors/ (e.g. '/sponsors/acme.png', square,
//   at least 96×96). It must live on this site: the Content Security Policy
//   blocks images from anywhere else.
//   url: their site. Links open in a new tab, marked rel="sponsored", and
//   carry no tracking.

// The one big slot at the top. null shows an open slot.
export const POWERED_BY = null;
// e.g. { name: 'Acme', tagline: 'Databases for agentic developers', url: 'https://acme.dev', logo: '/sponsors/acme.png' }

export const SPONSORS = [
  // { name: 'Acme', tagline: 'Short line about them', url: 'https://acme.dev', logo: '/sponsors/acme.png' },
];

// Always show at least this many tiles, padding with open slots.
export const MIN_TILES = 4;

// Where sponsors get in touch.
export const SPONSOR_CONTACT = { label: 'DM me on X', handle: '@SudoIgis', url: 'https://x.com/SudoIgis' };

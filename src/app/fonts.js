// Fonts are downloaded at build time and served from this site, so the page
// makes no requests to Google (or anyone) when it runs.
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';

export const sans = Space_Grotesk({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-sans', display: 'swap' });
export const body = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-body', display: 'swap' });
export const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-mono', display: 'swap' });

export const fontVars = `${sans.variable} ${body.variable} ${mono.variable}`;

import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import { env } from '@/lib/env';
import { SITE_DESCRIPTION, SITE_NAME, SITE_ROLE } from '@/lib/site';
import './globals.css';

const fontDisplay = Space_Grotesk({
  variable: '--font-display',
  subsets: ['latin'],
  display: 'swap',
});

const fontBody = Inter({
  variable: '--font-body',
  weight: ['300', '400', '500', '600'],
  subsets: ['latin'],
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  variable: '--font-mono',
  weight: ['400', '700'],
  subsets: ['latin'],
  display: 'swap',
  // Mono text is below the fold or in the console: its font must not compete with the LCP image on a slow connection.
  preload: false,
});

const DEFAULT_TITLE = `${SITE_NAME} · ${SITE_ROLE}`;

// The share image is app/opengraph-image.jpg (D21); Twitter falls back to it, so there is no twitter-image file.
// A page's own `openGraph` object replaces this one (type, locale, site name and the share image included), so pages that set their
// `og:url` build it from the parent's with generateMetadata.
// Open Graph and Twitter titles and descriptions are left out: Next fills them from each page's own title and description.
export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: DEFAULT_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', locale: 'es_CL', siteName: SITE_NAME, url: '/' },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // data-scroll-behavior: Next turns html's smooth scroll off while it routes, so a client navigation lands at the top (S1); #anchors stay smooth.
    <html
      lang='es'
      data-scroll-behavior='smooth'
      className={`${fontDisplay.variable} ${fontBody.variable} ${fontMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}

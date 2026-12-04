import type { Metadata, Viewport } from 'next';
import { Inter, Manrope, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu } from 'next/font/google';
import './globals.css';
import { GlobalOverlays } from '@/components/layout/GlobalOverlays';

const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
});

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

const notoNastaliq = Noto_Nastaliq_Urdu({
  variable: '--font-noto-nastaliq',
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
});

const notoNaskh = Noto_Naskh_Arabic({
  variable: '--font-noto-naskh',
  subsets: ['arabic'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'Awaz-e-Shehr — Voice AI Electricity Complaint Assistant',
  description:
    'Independent voice-first AI assistant for Karachi electricity customers. Speak in Urdu or English, review every detail, and approve before sending.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Awaz-e-Shehr',
  },
  openGraph: {
    title: 'Awaz-e-Shehr — Voice AI Electricity Complaint Assistant',
    description:
      'Your voice. Your city. Your solution. Independent AI assistant for preparing electricity complaints in Urdu or English.',
  },
};

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${inter.variable} ${notoNastaliq.variable} ${notoNaskh.variable} dark`}
    >
      <body className="min-h-screen bg-page text-white antialiased">
        <GlobalOverlays>{children}</GlobalOverlays>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import {
  Cormorant_Garamond,
  DM_Sans,
  DM_Mono,
  Playfair_Display,
} from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import ShellWrapper from '@/components/ShellWrapper';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
  preload: true,
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal'],
  variable: '--font-body',
  display: 'swap',
  preload: true,
});

const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  style: ['normal'],
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-script',
  display: 'swap',
  preload: true,
});

export const metadata: Metadata = {
  title: 'WasteVision AI — Intelligent Waste Detection',
  description:
    'AI-powered waste detection system using YOLOv8. Upload an image and instantly identify general waste, plastic bags, and plastic bottles.',
  keywords: ['waste detection', 'AI', 'YOLOv8', 'computer vision', 'recycling', 'environment'],
  openGraph: {
    title: 'WasteVision AI',
    description: 'Intelligent waste classification powered by YOLOv8',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const fontClasses = [
    cormorant.variable,
    dmSans.variable,
    dmMono.variable,
    playfair.variable,
  ].join(' ');

  return (
    <html lang="en" className={fontClasses} data-scroll-behavior="smooth">
      <head>
        <link rel="icon" type="image/svg+xml" href="/logo.svg" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={process.env.NEXT_PUBLIC_SUPABASE_URL || ''} />
      </head>
      <body>
        <AuthProvider>
          <ShellWrapper>{children}</ShellWrapper>
        </AuthProvider>
      </body>
    </html>
  );
}

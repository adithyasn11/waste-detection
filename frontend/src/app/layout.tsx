import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { AuthProvider } from '@/context/AuthContext';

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
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <AuthProvider>
          <Navbar />
          <main style={{ position: 'relative', zIndex: 1 }}>{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}

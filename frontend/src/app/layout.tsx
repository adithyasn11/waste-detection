import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';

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
    <html lang="en">
      <body>
        <Navbar />
        <main style={{ position: 'relative', zIndex: 1 }}>{children}</main>
        <footer style={{
          position: 'relative', zIndex: 1, textAlign: 'center', padding: '24px',
          color: 'var(--col-text-muted)', fontSize: '0.85rem',
          borderTop: '1px solid var(--col-border)', marginTop: '60px',
        }}>
          <span>Built with ❤️ using </span>
          <strong style={{ color: 'var(--col-primary)' }}>YOLOv8m</strong>
          <span> + </span>
          <strong style={{ color: 'var(--col-accent)' }}>FastAPI</strong>
          <span> + </span>
          <strong style={{ color: '#e879f9' }}>Next.js</strong>
          <span style={{ display: 'block', marginTop: '6px', fontSize: '0.8rem' }}>
            © {new Date().getFullYear()} WasteVision AI — For educational & environmental research
          </span>
        </footer>
      </body>
    </html>
  );
}

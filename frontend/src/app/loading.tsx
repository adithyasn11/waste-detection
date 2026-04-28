import PageLoader from '@/components/PageLoader';

// Shown by Next.js App Router during Suspense boundaries and route transitions
export default function Loading() {
  return <PageLoader visible={true} />;
}

import { redirect } from 'next/navigation';

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function AuthLegacyCatchAllPage({
  params,
  searchParams,
}: {
  params: { legacy?: string[] };
  searchParams?: SearchParams;
}) {
  const firstSegment = decodeURIComponent(params.legacy?.[0] ?? '');
  const embeddedQueryIndex = firstSegment.indexOf('?');

  if (embeddedQueryIndex >= 0) {
    const cleanSegment = firstSegment.slice(0, embeddedQueryIndex);
    const embeddedQuery = firstSegment.slice(embeddedQueryIndex + 1);
    if (cleanSegment === 'login' || cleanSegment === 'signup' || cleanSegment === 'forgot-password' || cleanSegment === 'callback') {
      redirect(`/auth/${cleanSegment}${embeddedQuery ? `?${embeddedQuery}` : ''}`);
    }
  }

  const next = firstValue(searchParams?.next);
  if (next && next.startsWith('/')) {
    redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  }

  redirect('/auth/login');
}


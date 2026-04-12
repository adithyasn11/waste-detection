import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';

const BUCKET   = process.env.AWS_S3_BUCKET_NAME!;
const REGION   = process.env.AWS_S3_REGION || 'ap-south-1';
const KEY_ID   = process.env.AWS_ACCESS_KEY_ID!;
const SECRET   = process.env.AWS_SECRET_ACCESS_KEY!;

const ALLOWED_FOLDERS = new Set(['avatars', 'id-documents']);
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

function s3PublicUrl(key: string) {
  return `https://${BUCKET}.s3.${REGION}.amazonaws.com/${key}`;
}

export async function POST(req: NextRequest) {
  // ── Config check ──────────────────────────────────────────────────────────
  if (!BUCKET || !KEY_ID || !SECRET) {
    return NextResponse.json({ error: 'S3 not configured on server' }, { status: 500 });
  }

  const folder = req.nextUrl.searchParams.get('folder');
  if (!folder || !ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
  }

  // ── Parse multipart body ──────────────────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Could not parse form data' }, { status: 400 });
  }

  const file = formData.get('file') as File | null;
  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: 'File too large (max 10 MB)' }, { status: 413 });
  }

  const allowed = file.type.startsWith('image/') || file.type === 'application/pdf';
  if (!allowed) {
    return NextResponse.json({ error: 'Only images and PDFs allowed' }, { status: 400 });
  }

  // ── Upload to S3 ──────────────────────────────────────────────────────────
  const ext  = (file.name || 'file').split('.').pop()?.toLowerCase() || 'jpg';
  const key  = `${folder}/${randomUUID()}.${ext}`;
  const body = Buffer.from(await file.arrayBuffer());

  const client = new S3Client({
    region: REGION,
    credentials: { accessKeyId: KEY_ID, secretAccessKey: SECRET },
  });

  try {
    await client.send(new PutObjectCommand({
      Bucket:      BUCKET,
      Key:         key,
      Body:        body,
      ContentType: file.type,
    }));
  } catch (err) {
    console.error('[upload-asset] S3 error:', err);
    return NextResponse.json({ error: 'S3 upload failed' }, { status: 500 });
  }

  return NextResponse.json({ url: s3PublicUrl(key), key });
}

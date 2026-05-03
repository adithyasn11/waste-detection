import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

const BUCKET  = process.env.AWS_S3_BUCKET_NAME!;
const REGION  = process.env.AWS_S3_REGION || 'ap-south-1';
const KEY_ID  = process.env.AWS_ACCESS_KEY_ID!;
const SECRET  = process.env.AWS_SECRET_ACCESS_KEY!;

const ALLOWED_FOLDERS = new Set(['avatars', 'id-documents']);

function s3PublicUrl(key: string) {
  return `https://${BUCKET}.s3.${REGION}.amazonaws.com/${key}`;
}

// Returns a presigned PUT URL — the browser uploads directly to S3,
// so the file bytes never pass through Vercel (no 4.5 MB limit hit).
export async function POST(req: NextRequest) {
  if (!BUCKET || !KEY_ID || !SECRET) {
    return NextResponse.json({ error: 'S3 not configured on server' }, { status: 500 });
  }

  const folder = req.nextUrl.searchParams.get('folder');
  if (!folder || !ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
  }

  let body: { filename?: string; contentType?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Expected JSON body with filename and contentType' }, { status: 400 });
  }

  const { filename = 'file', contentType = 'application/octet-stream' } = body;
  const allowed = contentType.startsWith('image/') || contentType === 'application/pdf';
  if (!allowed) {
    return NextResponse.json({ error: 'Only images and PDFs allowed' }, { status: 400 });
  }

  const ext = (filename.split('.').pop()?.toLowerCase()) || 'jpg';
  const key = `${folder}/${randomUUID()}.${ext}`;

  const client = new S3Client({
    region: REGION,
    credentials: { accessKeyId: KEY_ID, secretAccessKey: SECRET },
  });

  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });

  return NextResponse.json({ uploadUrl, publicUrl: s3PublicUrl(key), key });
}

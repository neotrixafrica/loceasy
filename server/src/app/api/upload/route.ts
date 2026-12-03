import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { getCurrentUser } from '@/lib/session';

const BUCKET = process.env.S3_BUCKET || 'loceasy-images';
const s3 = new S3Client({ forcePathStyle: true });

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/tiff',
  'image/bmp',
  'image/avif',
  'image/svg+xml',
];
const MAX_SIZE = 5 * 1024 * 1024;
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1920;
const WEBP_QUALITY = 85;

async function uploadImage(buffer: Buffer): Promise<string> {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (!endpoint) {
    throw new Error('Object storage is not configured (AWS_ENDPOINT_URL_S3 missing)');
  }

  const key = `listings/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.webp`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return `${endpoint.replace(/\/$/, '')}/${BUCKET}/${key}`;
}

async function convertToWebp(buffer: Buffer, contentType: string): Promise<Buffer> {
  const isAnimated = contentType === 'image/gif' || contentType === 'image/webp';
  const pipeline = sharp(buffer, {
    animated: isAnimated,
    limitInputPixels: 100_000_000,
  })
    .rotate()
    .resize({
      width: MAX_WIDTH,
      height: MAX_HEIGHT,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({
      quality: WEBP_QUALITY,
      effort: 4,
      smartSubsample: true,
    });

  return pipeline.toBuffer();
}

export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type' }, { status: 400 });
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File too large (max 5MB)' }, { status: 413 });
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());
    const outputBuffer = await convertToWebp(inputBuffer, file.type);
    const url = await uploadImage(outputBuffer);

    return NextResponse.json({ url });
  } catch (error) {
    console.error('POST /api/upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

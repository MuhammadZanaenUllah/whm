import { NextRequest, NextResponse } from 'next/server';
import https from 'https';

const BACKEND = process.env.BACKEND_URL || 'https://65.21.125.14:2087';
const agent = new https.Agent({ rejectUnauthorized: false });

function buildForwardHeaders(request: NextRequest): Record<string, string> {
  const skip = new Set(['host', 'connection', 'transfer-encoding', 'te', 'trailer', 'upgrade']);
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    if (!skip.has(key.toLowerCase())) headers[key] = value;
  });
  return headers;
}

async function proxyRequest(request: NextRequest, params: { path: string[] }): Promise<Response> {
  const path = params.path.join('/');
  const searchParams = new URL(request.url).searchParams.toString();
  const targetUrl = `${BACKEND}/${path}${searchParams ? `?${searchParams}` : ''}`;

  const forwardHeaders = buildForwardHeaders(request);
  let body: string | undefined;
  if (!['GET', 'HEAD'].includes(request.method)) {
    body = await request.text();
  }

  return new Promise<Response>((resolve) => {
    const url = new URL(targetUrl);
    const req = https.request(
      {
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + (url.search || ''),
        method: request.method,
        headers: forwardHeaders,
        agent,
      },
      (res) => {
        const contentType = res.headers['content-type'] || '';
        const responseHeaders = new Headers();
        Object.entries(res.headers).forEach(([k, v]) => {
          if (v && !['transfer-encoding', 'connection'].includes(k)) {
            responseHeaders.set(k, Array.isArray(v) ? v.join(', ') : v);
          }
        });

        if (contentType.includes('text/event-stream')) {
          // SSE: pipe directly without buffering — the stream never ends so we
          // must NOT collect chunks and wait for 'end'.
          const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
          const writer = writable.getWriter();
          const encoder = new TextEncoder();

          res.on('data', (chunk: Buffer) => {
            writer.write(encoder.encode(chunk.toString())).catch(() => {});
          });
          res.on('end', () => writer.close().catch(() => {}));
          res.on('error', () => writer.abort().catch(() => {}));

          resolve(
            new Response(readable, {
              status: res.statusCode ?? 200,
              headers: responseHeaders,
            }),
          );
        } else {
          // Non-streaming: buffer and return once complete
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            resolve(
              new NextResponse(Buffer.concat(chunks), {
                status: res.statusCode ?? 200,
                headers: responseHeaders,
              }),
            );
          });
        }
      },
    );

    req.on('error', (err) => {
      resolve(
        NextResponse.json(
          { error: { code: 'PROXY_ERROR', message: err.message } },
          { status: 502 },
        ),
      );
    });

    if (body) req.write(body);
    req.end();
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}
export async function PUT(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}
export async function OPTIONS(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(request, await params);
}

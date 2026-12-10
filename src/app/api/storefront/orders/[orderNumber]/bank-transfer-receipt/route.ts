import { NextRequest, NextResponse } from "next/server";

import { UPSTREAM_API_URL as API_BASE_URL, upstreamHeaders } from "@/lib/api/upstream";

type RouteContext = {
  params: Promise<{ orderNumber: string }>;
};

// Receipt ≤ 10 MB (#4) plus room for the multipart envelope.
const MAX_BODY_BYTES = 10 * 1024 * 1024 + 64 * 1024;

/**
 * #4: bank-transfer receipt upload (multipart `file`). Signed-in shoppers send their JWT;
 * guests send ?email=. The multipart body and its boundary are passed through unchanged.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  if (!API_BASE_URL) {
    return NextResponse.json({ message: "NEXT_PUBLIC_API_URL is not configured" }, { status: 500 });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ code: "FILE_TOO_LARGE", message: "File is larger than 10 MB" }, { status: 413 });
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ code: "FILE_TOO_LARGE", message: "File is larger than 10 MB" }, { status: 413 });
  }

  const { orderNumber } = await context.params;
  const url = new URL(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/bank-transfer-receipt`,
    API_BASE_URL,
  );
  request.nextUrl.searchParams.forEach((value, key) => url.searchParams.set(key, value));

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { ...upstreamHeaders(request),
        Accept: "application/json",
        ...(request.headers.get("content-type")
          ? { "Content-Type": request.headers.get("content-type") as string }
          : {}),
        ...(request.headers.get("authorization")
          ? { Authorization: request.headers.get("authorization") as string }
          : {}),
        ...(request.headers.get("x-lang")
          ? { "X-Lang": request.headers.get("x-lang") as string }
          : {}),
      },
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ message: "Upload service is temporarily unavailable" }, { status: 502 });
  }

  if (response.status === 204) return new Response(null, { status: 204 });

  return new Response(await response.arrayBuffer(), {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
      ...(response.headers.has("retry-after") ? { "Retry-After": response.headers.get("retry-after")! } : {}),
    },
  });
}

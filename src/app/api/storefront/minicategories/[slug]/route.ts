import { NextRequest, NextResponse } from "next/server";

import { UPSTREAM_API_URL as API_BASE_URL, upstreamHeaders } from "@/lib/api/upstream";

type RouteContext = { params: Promise<{ slug: string }> };

// #25: minicategories detail (carries the final whatsAppNumber: own → category → general).
export async function GET(request: NextRequest, context: RouteContext) {
  if (!API_BASE_URL) {
    return NextResponse.json({ message: "NEXT_PUBLIC_API_URL is not configured" }, { status: 500 });
  }

  const { slug } = await context.params;
  const url = new URL(`/api/storefront/minicategories/${encodeURIComponent(slug)}`, API_BASE_URL);
  request.nextUrl.searchParams.forEach((value, key) => url.searchParams.set(key, value));
  const response = await fetch(url, {
    headers: { ...upstreamHeaders(request),
      Accept: "application/json",
      "X-Lang": request.headers.get("x-lang") ?? "ka",
    },
    cache: "no-store",
  });

  return new NextResponse(await response.arrayBuffer(), {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
      ...(response.headers.has("retry-after") ? { "Retry-After": response.headers.get("retry-after")! } : {}),
    },
  });
}

import { NextRequest, NextResponse } from "next/server";

import { UPSTREAM_API_URL as API_BASE_URL, upstreamHeaders } from "@/lib/api/upstream";

// #25: general WhatsApp number (home, cart and other pages without a category).
export async function GET(request: NextRequest) {
  if (!API_BASE_URL) {
    return NextResponse.json({ message: "NEXT_PUBLIC_API_URL is not configured" }, { status: 500 });
  }

  const url = new URL("/api/storefront/whatsapp-number", API_BASE_URL);
  const response = await fetch(url, {
    headers: { ...upstreamHeaders(request), Accept: "application/json" },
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

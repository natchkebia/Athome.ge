import { NextRequest, NextResponse } from "next/server";

import { UPSTREAM_API_URL as API_BASE_URL, upstreamHeaders } from "@/lib/api/upstream";

type RouteContext = {
  params: Promise<{ orderNumber: string }>;
};

/**
 * Bank-transfer invoice PDF (B5). Signed-in shoppers send their JWT; guests send
 * ?email=. The PDF and its Content-Disposition file name are passed through.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  if (!API_BASE_URL) {
    return NextResponse.json({ message: "API upstream is not configured" }, { status: 500 });
  }

  const { orderNumber } = await context.params;
  const url = new URL(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/bank-transfer-invoice`,
    API_BASE_URL,
  );
  const email = request.nextUrl.searchParams.get("email");
  if (email) url.searchParams.set("email", email);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        ...upstreamHeaders(request),
        Accept: "application/pdf, application/problem+json, application/json",
        ...(request.headers.get("authorization")
          ? { Authorization: request.headers.get("authorization") as string }
          : {}),
        ...(request.headers.get("x-lang")
          ? { "X-Lang": request.headers.get("x-lang") as string }
          : {}),
      },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ message: "Invoice service is temporarily unavailable" }, { status: 502 });
  }

  const headers: Record<string, string> = {
    "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": "no-store",
  };
  const disposition = response.headers.get("content-disposition");
  if (disposition) headers["Content-Disposition"] = disposition;
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) headers["Retry-After"] = retryAfter;

  return new Response(response.status === 204 ? null : await response.arrayBuffer(), {
    status: response.status,
    headers,
  });
}

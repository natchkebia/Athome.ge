import type { NextRequest } from "next/server";
import { GET as proxyGet, PUT as proxyPut } from "./[...segments]/route";
const context = () => ({ params: Promise.resolve({ segments: [] as string[] }) });
export function GET(request: NextRequest) { return proxyGet(request, context()); }
export function PUT(request: NextRequest) { return proxyPut(request, context()); }

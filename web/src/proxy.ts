import { NextResponse, type NextRequest } from "next/server";
import { LIVE_HOSTS } from "@/toggle";

/**
 * The FastAPI backend limits OTPs, sign-in and search per visitor IP. Every API call reaches it through this site's
 * /api/v1 rewrite, so without this it would see Vercel's address for everyone and all visitors would share one limit.
 * Same contract as main-websie's client/shared/src/client-ip.ts and server/app/services/client_ip.py: the visitor's
 * IP in x-fmd-client-ip, vouched for by PROXY_SECRET (server-only, the same value as the API's).
 */
const CLIENT_IP = "x-fmd-client-ip";
const PROXY_SECRET = "x-fmd-proxy-secret";

function forApi(request: NextRequest) {
  const headers = new Headers(request.headers);
  // never pass on copies a browser sent
  headers.delete(CLIENT_IP);
  headers.delete(PROXY_SECRET);
  // Vercel overwrites x-real-ip, so a browser can't forge it; elsewhere (local dev) the API uses the address it sees
  const ip = process.env.VERCEL ? request.headers.get("x-real-ip")?.trim() : null;
  const secret = process.env.PROXY_SECRET;
  if (ip && secret) {
    headers.set(CLIENT_IP, ip);
    headers.set(PROXY_SECRET, secret);
  }
  return NextResponse.next({ request: { headers } });
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/v1/")) return forApi(request);
  // On the production site, only the home page is open; any other page redirects to it (toggle.ts, LIVE_HOSTS).
  const host = request.headers.get("host")?.split(":")[0] ?? "";
  if (request.nextUrl.pathname !== "/" && LIVE_HOSTS.includes(host)) return NextResponse.redirect(new URL("/", request.url));
}

// pages, plus the FastAPI rewrite (/api/v1); not Next's own files, this site's other /api routes, or anything with a
// file extension (images, models, robots.txt, the sitemap)
export const config = { matcher: ["/api/v1/:path*", "/((?!_next/|api/|.*\\..*).*)"] };

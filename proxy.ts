import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { origin } from "./lib/origin";

// This is only an early redirect. The server verifies all private data requests with the selected provider.
export async function proxy(req: NextRequest) {
  if (
    (req.cookies.has("prysm-firebase") || req.cookies.has("prysm-passkey")) &&
    req.nextUrl.pathname !== "/reset-password"
  ) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    req.cookies.getAll().some((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
  ) {
    let response = NextResponse.next({ request: req });
    // Refresh cookies before server rendering. Authorization is checked independently via getUser.
    const db = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => req.cookies.getAll(),
          setAll(list) {
            for (const { name, value } of list) req.cookies.set(name, value);
            response = NextResponse.next({ request: req });
            for (const { name, value, options } of list)
              response.cookies.set(name, value, {
                ...options,
                path: "/",
                httpOnly: true,
                secure: origin.startsWith("https:"),
                sameSite: "lax",
              });
          },
        },
      },
    );
    await db.auth.getSession();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const host = req.headers.get("host") || "";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const login = new URL(
    "/login",
    local ? "http://" + host : origin.startsWith("https:") ? origin : req.nextUrl.origin,
  );
  login.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(login, {
    status: 307,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const config = {
  matcher: ["/app/:path*", "/settings/:path*", "/onboarding", "/reset-password"],
};

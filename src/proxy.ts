import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/account", "/checkout", "/admin"];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isPublicStudioLanding =
    pathname === "/workspace/studio" ||
    pathname === "/workspace/studio/" ||
    (process.env.NODE_ENV !== "production" && pathname === "/workspace/studio/viewer-lab") ||
    pathname === "/workspace/tools" ||
    pathname.startsWith("/workspace/tools/");
  const isProtected =
    !isPublicStudioLanding &&
    (pathname.startsWith("/workspace/") ||
      PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      ));

  if (isProtected) {
    const session = request.cookies.get("__session")?.value;
    if (!session) {
      const signInUrl = request.nextUrl.clone();
      signInUrl.pathname = "/sign-in";
      signInUrl.searchParams.set("next", pathname + request.nextUrl.search);
      return NextResponse.redirect(signInUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

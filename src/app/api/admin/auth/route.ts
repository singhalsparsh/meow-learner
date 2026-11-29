import { NextResponse } from "next/server";

const FALLBACK_PASSWORD = "Guessit@12";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string };
    const expected = process.env.ADMIN_PASSWORD ?? FALLBACK_PASSWORD;
    if (body.password === expected) {
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false, error: "Invalid password" }, { status: 401 });
  } catch {
    return NextResponse.json({ ok: false, error: "Bad request" }, { status: 400 });
  }
}

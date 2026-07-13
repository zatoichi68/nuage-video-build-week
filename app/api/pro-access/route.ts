import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

export async function POST(request: NextRequest) {
  let body: { password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 }); }

  if (!process.env.PRO_ACCESS_PASSWORD) {
    return NextResponse.json({ code: "PRO_NOT_CONFIGURED" }, { status: 503 });
  }
  if (!hasValidProPassword(body.password)) {
    return NextResponse.json({ code: "INVALID_PASSWORD" }, { status: 401 });
  }
  return NextResponse.json({ authorized: true });
}

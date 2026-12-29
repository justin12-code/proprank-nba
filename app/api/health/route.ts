import { NextResponse } from "next/server";
export async function GET() {
  return NextResponse.json({ status: "ok", providerKeyConfigured: Boolean(process.env.DUNKAPI_API_KEY) });
}

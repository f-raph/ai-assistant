import { NextResponse } from "next/server";
import { store } from "../../../lib/store";

// Read fresh on every request, never cached at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await store.summary());
}

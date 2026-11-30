import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { readOrder } from "@/lib/admin/athletics/discipline-requests";

/**
 * The public order of the disciplines (`disciplines:Publish` upstream; takes
 * effect at once). Every live discipline must be named once; a list that
 * changed under the editor comes back as `invalidListOrder`.
 */
export const PUT = async (request: Request) => {
  const parsed = readOrder(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite("/disciplines/order", { method: "PUT", body: parsed.body });
};

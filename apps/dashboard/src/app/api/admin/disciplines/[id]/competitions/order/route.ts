import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readOrder } from "@/lib/admin/athletics/discipline-requests";

/**
 * The order of a discipline's competitions on its page
 * (`disciplines:Update` upstream, and `assertCanEdit`). Every competition
 * once; a list that changed under the editor is `invalidListOrder`.
 */
export const PUT = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!isMongoId(id)) {
    return NextResponse.json({ code: "notFound" }, { status: 404 });
  }
  const parsed = readOrder(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}/competitions/order`, { method: "PUT", body: parsed.body });
};

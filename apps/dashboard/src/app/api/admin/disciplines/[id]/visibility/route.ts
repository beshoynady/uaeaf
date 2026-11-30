import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readDisciplineVisibility } from "@/lib/admin/athletics/discipline-requests";

/**
 * The discipline's two operational switches (owner Decision 1): shown on the
 * site, and available in the clubs' filter. `disciplines:Publish` upstream;
 * they take effect at once, outside the draft, and are allowed during a
 * review. This is the only route either switch writes through.
 */
export const PATCH = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!isMongoId(id)) {
    return NextResponse.json({ code: "notFound" }, { status: 404 });
  }
  const parsed = readDisciplineVisibility(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}/visibility`, { method: "PATCH", body: parsed.body });
};

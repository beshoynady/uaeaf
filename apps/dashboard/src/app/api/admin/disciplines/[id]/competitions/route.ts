import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readCreateCompetition } from "@/lib/admin/athletics/discipline-requests";

/**
 * Adds a competition to a discipline (`disciplines:Update` upstream, and
 * `assertCanEdit`). The API answers with the whole discipline; refusals
 * (`slugTaken`, `competitionRecordDuplicate`, `ageCategoryUnknown`) come back
 * with what they name.
 */
export const POST = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!isMongoId(id)) {
    return NextResponse.json({ code: "notFound" }, { status: 404 });
  }
  const parsed = readCreateCompetition(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/disciplines/${id}/competitions`, { method: "POST", body: parsed.body });
};

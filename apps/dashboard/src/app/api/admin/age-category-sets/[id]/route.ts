import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { isMongoId } from "@/lib/admin/request-shapes";
import { readPatchAgeCategorySet } from "@/lib/admin/athletics/requests";

/**
 * Saves the whole draft of one set (`ageCategorySets:Update` upstream, and
 * `assertCanEdit` at the moment of the write).
 *
 * Not the generic editorial save, which forwards a body as sent: this one is
 * read field by field first, so a malformed draft is a 400 here rather than a
 * round trip, and a stray key never reaches the API's whitelist. The API's
 * own refusals — `ageCategoryInvalidRange`, `ageCategoryDuplicateCode`,
 * `ageCategoryOverlap`, `ageCategoryInUse` — come back with the row or codes
 * they name (`failureDetails`).
 */
export const PATCH = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  // The URL never chooses the upstream route: a malformed id is an address
  // that names nothing.
  if (!isMongoId(id)) {
    return NextResponse.json({ code: "notFound" }, { status: 404 });
  }
  const parsed = readPatchAgeCategorySet(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite(`/age-category-sets/${id}`, { method: "PATCH", body: parsed.body });
};

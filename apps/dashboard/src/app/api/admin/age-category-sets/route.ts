import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { readCreateAgeCategorySet } from "@/lib/admin/athletics/requests";

/**
 * Opens a season's age-category set as a draft — empty, or copied from
 * another season's set (`ageCategorySets:Create` upstream). A season that
 * already has a set is answered 409 `conflict` by the API.
 *
 * Publishing, submitting and restoring go through the generic editorial
 * routes (`/api/admin/editorial/ageCategorySets/...`); this module adds only
 * the two writes those do not cover.
 */
export const POST = async (request: Request) => {
  const parsed = readCreateAgeCategorySet(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite("/age-category-sets", { method: "POST", body: parsed.body });
};

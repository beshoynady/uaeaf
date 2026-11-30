import { NextResponse } from "next/server";
import { forwardWrite } from "@/lib/api/admin-write";
import { readJson } from "@/lib/admin/hero-requests";
import { readCreateDiscipline } from "@/lib/admin/athletics/discipline-requests";

/**
 * Adds a discipline as a draft (`disciplines:Create` upstream).
 *
 * Read field by field first, so a malformed body is a 400 here and a stray
 * key never reaches the API's whitelist. A taken address comes back as
 * `slugTaken`.
 */
export const POST = async (request: Request) => {
  const parsed = readCreateDiscipline(await readJson(request));
  if (!parsed.ok) {
    return NextResponse.json({ code: "invalidRequest" }, { status: 400 });
  }
  return forwardWrite("/disciplines", { method: "POST", body: parsed.body });
};

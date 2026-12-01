"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BUTTON_SECONDARY } from "@/components/ui/interactive";
import { SwitchField } from "@/components/ui/switch-field";
import { useToast } from "@/components/ui/toast";
import { WriteFailure } from "@/components/ui/write-failure";
import { UiIcon } from "@/lib/icons/ui-icons";
import { localized } from "@/lib/api/types";
import { toAdminDiscipline, toAdminDisciplines } from "@/lib/admin/athletics/discipline-draft";
import { useDisciplineWrite } from "@/lib/admin/athletics/use-discipline-write";
import type { AdminDiscipline } from "@/lib/admin/athletics/discipline-draft";
import type { DisciplinePermissions } from "@/lib/admin/athletics/disciplines-screen";
import { CountChip, DragGrip, MeasurementChip, MoveButtons, WarningNote, moved, useGendersText } from "./discipline-parts";

/**
 * The disciplines and their competitions (dash-01).
 *
 * -- What writes where (owner Decision 1) ------------------------------------
 *
 * Each discipline row carries two independent switches — shown on the site,
 * available in the clubs' filter — and each competition row one. They send
 * only to the visibility routes, take effect at once, and are never part of
 * a draft. The order of the rows is the public order, written through
 * `PUT /disciplines/order` the moment a row moves. All three are
 * `disciplines:Publish`; without it they are disabled, and the reason is
 * printed above the table and carried in each control's name.
 *
 * Each write reads the list as it is at the press (CLAUDE.md §31) and the
 * answer replaces it, so what is drawn is always what the API stored. A
 * refusal leaves the list as it was and is put on screen by name.
 *
 * -- Reordering ----------------------------------------------------------------
 *
 * By dragging a row's handle, and — because a drag is pointer-only — by the
 * move up and move down buttons on every row, named for it. The new position
 * is announced.
 */
const ROW_COLUMNS =
  "xl:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_auto]";
const SUB_COLUMNS =
  "xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_auto]";

export const DisciplinesBoard = ({
  disciplines,
  permissions,
  locale,
}: {
  disciplines: AdminDiscipline[];
  permissions: DisciplinePermissions;
  locale: "ar" | "en";
}) => {
  const t = useTranslations("Disciplines");
  const toast = useToast();
  const gendersText = useGendersText();
  const { busy, failure, send, json } = useDisciplineWrite();

  const [rows, setRows] = useState<AdminDiscipline[]>(disciplines);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const canSwitch = permissions.canPublish && busy === null;
  const locked = permissions.canPublish ? "" : ` (${t("needsPublish")})`;
  const nameOf = (discipline: AdminDiscipline) => localized(discipline.name, locale);

  /** Puts one discipline as the API answered it back in the list. */
  const replace = (body: unknown) => {
    const next = toAdminDiscipline(body);
    if (next) setRows((current) => current.map((row) => (row.id === next.id ? next : row)));
  };

  // ── Operational writes ────────────────────────────────────────────────────

  const setDisciplineSwitch = async (
    discipline: AdminDiscipline,
    key: "isVisible" | "isAvailableInClubs",
    value: boolean,
  ) => {
    const outcome = await send(
      `${key}:${discipline.id}`,
      `/api/admin/disciplines/${discipline.id}/visibility`,
      json({ [key]: value }, "PATCH"),
    );
    if (!outcome.ok) return;
    replace(outcome.body);
    toast.show({
      tone: "success",
      title: t(`${key}${value ? "On" : "Off"}Toast`),
      description: nameOf(discipline),
      source: "api",
      dedupeKey: `disciplines:${key}`,
    });
  };

  const setCompetitionSwitch = async (discipline: AdminDiscipline, competitionId: string, value: boolean) => {
    const outcome = await send(
      `competition:${competitionId}`,
      `/api/admin/disciplines/${discipline.id}/competitions/${competitionId}/visibility`,
      json({ isVisible: value }, "PATCH"),
    );
    if (outcome.ok) replace(outcome.body);
  };

  const moveTo = async (id: string, target: number) => {
    // Read now: the list as it stands at the press is the order sent.
    const from = rows.findIndex((row) => row.id === id);
    const next = moved(rows, from, target);
    if (!next || !permissions.canPublish) return;
    const outcome = await send("order", "/api/admin/disciplines/order", json({ ids: next.map((row) => row.id) }, "PUT"));
    if (!outcome.ok) return;
    const stored = toAdminDisciplines(outcome.body);
    setRows(stored.length > 0 ? stored : next);
    setAnnouncement(t("movedTo", { name: nameOf(next[target]), position: target + 1 }));
  };

  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (rows.length === 0) {
    return (
      <EmptyState
        icon="inbox"
        title={t("emptyTitle")}
        body={permissions.canCreate ? t("emptyBody") : t("emptyBodyReadOnly")}
        action={
          permissions.canCreate ? (
            <Link href="/athletics/disciplines/new" className={`${BUTTON_SECONDARY} gap-2`}>
              <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
              {t("addDiscipline")}
            </Link>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="flex gap-2 text-body-sm text-[color:var(--color-text-secondary)]">
        <UiIcon name="circle-alert" className="mt-0.5 size-[var(--icon-size-xs)] shrink-0" />
        <span>{t("listInfo")}</span>
      </p>

      {permissions.canPublish ? null : <WarningNote id="disciplines-publish-note">{t("needsPublishNote")}</WarningNote>}

      <WriteFailure message={failure} />

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--color-border-default)] bg-[color:var(--color-surface-raised)]">
        <div
          aria-hidden="true"
          className={`hidden gap-3 border-b border-[color:var(--color-border-default)] bg-[color:var(--color-surface-sunken)] px-4 py-2.5 text-caption font-bold text-[color:var(--color-text-secondary)] xl:grid ${ROW_COLUMNS}`}
        >
          <span>#</span>
          <span>{t("colDiscipline")}</span>
          <span>{t("colCompetitions")}</span>
          <span>{t("colVisible")}</span>
          <span>{t("colClubs")}</span>
          <span />
        </div>

        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((discipline, at) => {
            const name = nameOf(discipline);
            const other = localized(discipline.name, locale === "ar" ? "en" : "ar");
            const expanded = open.has(discipline.id);
            const panelId = `discipline-${discipline.id}-competitions`;
            return (
              <li
                key={discipline.id}
                onDragOver={(event) => {
                  if (dragId) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragId) void moveTo(dragId, at);
                  setDragId(null);
                }}
                className={`border-b border-[color:var(--color-border-default)] last:border-b-0 ${dragId === discipline.id ? "bg-[color:var(--color-surface-sunken)]" : ""}`}
              >
                <div className={`grid items-center gap-3 px-4 py-3 sm:grid-cols-2 ${ROW_COLUMNS}`}>
                  <div className="flex items-center gap-2">
                    <DragGrip
                      disabled={!canSwitch}
                      onStart={() => setDragId(discipline.id)}
                      onEnd={() => setDragId(null)}
                    />
                    <span className="text-label text-[color:var(--color-text-muted)]">{at + 1}</span>
                  </div>

                  <div className="flex min-w-0 flex-col">
                    <span className="text-body font-bold text-[color:var(--color-text-primary)]">{name}</span>
                    {other ? (
                      <span
                        lang={locale === "ar" ? "en" : "ar"}
                        className="text-caption text-[color:var(--color-text-secondary)]"
                      >
                        {other}
                      </span>
                    ) : null}
                  </div>

                  <div>
                    <CountChip label={t("competitionsCount", { count: discipline.competitions.length })} />
                  </div>

                  <SwitchField
                    id={`visible-${discipline.id}`}
                    label={`${t("switchVisibleNamed", { name })}${locked}`}
                    labelHidden
                    checked={discipline.isVisible}
                    disabled={!canSwitch}
                    onChange={(checked) => void setDisciplineSwitch(discipline, "isVisible", checked)}
                  />

                  <SwitchField
                    id={`clubs-${discipline.id}`}
                    label={`${t("switchClubsNamed", { name })}${locked}`}
                    labelHidden
                    checked={discipline.isAvailableInClubs}
                    disabled={!canSwitch}
                    onChange={(checked) => void setDisciplineSwitch(discipline, "isAvailableInClubs", checked)}
                  />

                  <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2 xl:col-span-1">
                    <Link
                      href={`/athletics/disciplines/${discipline.id}/edit`}
                      aria-label={t("editNamed", { name })}
                      className={BUTTON_SECONDARY}
                    >
                      {t("edit")}
                    </Link>
                    <Button
                      variant="secondary"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      onClick={() => toggle(discipline.id)}
                    >
                      {expanded ? t("hideCompetitions") : t("showCompetitions")}
                    </Button>
                    <MoveButtons
                      name={name}
                      at={at}
                      count={rows.length}
                      disabled={!canSwitch}
                      onMove={(target) => void moveTo(discipline.id, target)}
                    />
                  </div>
                </div>

                {expanded ? (
                  <div id={panelId} className="px-4 pb-4">
                    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[color:var(--color-border-default)]">
                      <div
                        aria-hidden="true"
                        className={`hidden gap-3 border-b border-[color:var(--color-border-default)] px-4 py-2.5 text-caption font-bold text-[color:var(--color-text-secondary)] xl:grid ${SUB_COLUMNS}`}
                      >
                        <span>{t("colCompetition")}</span>
                        <span>{t("colMeasurement")}</span>
                        <span>{t("colGenders")}</span>
                        <span>{t("colMinAge")}</span>
                        <span>{t("colCompetitionVisible")}</span>
                        <span />
                      </div>
                      {discipline.competitions.length === 0 ? (
                        <p className="px-4 py-4 text-body-sm text-[color:var(--color-text-secondary)]">
                          {t("noCompetitions")}
                        </p>
                      ) : (
                        <ul className="m-0 list-none p-0">
                          {discipline.competitions.map((competition) => {
                            const competitionName = localized(competition.name, locale);
                            return (
                              <li
                                key={competition.id}
                                className={`grid items-center gap-3 border-b border-[color:var(--color-border-default)] px-4 py-3 last:border-b-0 sm:grid-cols-2 ${SUB_COLUMNS}`}
                              >
                                <span className="text-body-sm font-bold text-[color:var(--color-text-primary)]">
                                  {competitionName}
                                </span>
                                <span>
                                  <MeasurementChip measurement={competition.measurement} />
                                </span>
                                <span className="text-body-sm text-[color:var(--color-text-primary)]">
                                  {gendersText(competition.genders)}
                                </span>
                                <span className="text-body-sm text-[color:var(--color-text-primary)]" dir="auto">
                                  {competition.minAgeCategoryCode
                                    ? t("fromCategory", { code: competition.minAgeCategoryCode })
                                    : t("noMinCategory")}
                                </span>
                                <SwitchField
                                  id={`competition-visible-${competition.id}`}
                                  label={`${t("switchVisibleNamed", { name: competitionName })}${locked}`}
                                  labelHidden
                                  checked={competition.isVisible}
                                  disabled={!canSwitch}
                                  onChange={(checked) =>
                                    void setCompetitionSwitch(discipline, competition.id, checked)
                                  }
                                />
                                <span className="flex justify-end">
                                  <Link
                                    href={`/athletics/disciplines/${discipline.id}/competitions/${competition.id}/edit`}
                                    aria-label={t("editNamed", { name: competitionName })}
                                    className={BUTTON_SECONDARY}
                                  >
                                    {t("edit")}
                                  </Link>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {permissions.canUpdate ? (
                        <div className="border-t border-[color:var(--color-border-default)] p-3">
                          <Link
                            href={`/athletics/disciplines/${discipline.id}/competitions/new`}
                            className={`${BUTTON_SECONDARY} gap-2`}
                          >
                            <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
                            {t("addCompetitionTo", { name })}
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
};

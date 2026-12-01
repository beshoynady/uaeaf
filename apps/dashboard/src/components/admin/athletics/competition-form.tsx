"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { BilingualField } from "@/components/admin/bilingual-field";
import { MediaPicker } from "@/components/admin/pages/media-picker";
import { TextField } from "@/components/auth/text-field";
import { Button } from "@/components/ui/button";
import { ChoiceCard, ChoiceCardGroup } from "@/components/ui/choice-card";
import { FormSection } from "@/components/ui/form-section";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { BUTTON_GHOST, BUTTON_SECONDARY, FOCUS_RING } from "@/components/ui/interactive";
import { RequiredHint } from "@/components/ui/required-field";
import { SelectField } from "@/components/ui/select-field";
import { SettingsCard } from "@/components/ui/settings-card";
import { StickyFormActions } from "@/components/ui/sticky-form-actions";
import { SwitchField } from "@/components/ui/switch-field";
import { useToast } from "@/components/ui/toast";
import { WriteFailure } from "@/components/ui/write-failure";
import { UiIcon } from "@/lib/icons/ui-icons";
import { localized } from "@/lib/api/types";
import { suggestSlug } from "@/lib/admin/articles";
import { formatSeasonDay } from "@/lib/admin/seasons/season-dates";
import { useUnsavedGuard } from "@/lib/admin/use-unsaved-guard";
import {
  competitionProblems,
  draftFromCompetition,
  hasCompetitionProblems,
  newRuleKey,
  toCompetitionBody,
} from "@/lib/admin/athletics/competition-draft";
import { COMPETITION_GENDERS, COMPETITION_MEASUREMENTS, createdCompetitionId, toAdminDiscipline } from "@/lib/admin/athletics/discipline-draft";
import { useDisciplineWrite } from "@/lib/admin/athletics/use-discipline-write";
import type { CompetitionDraft, CompetitionProblem, RuleDraft } from "@/lib/admin/athletics/competition-draft";
import type { AdminCompetition, AdminDiscipline, CompetitionGender } from "@/lib/admin/athletics/discipline-draft";
import type { AgeCategoryChoices, DisciplinePermissions } from "@/lib/admin/athletics/disciplines-screen";
import type { MediaAssetOption } from "@/components/admin/pages/media-picker";
import type { CompetitionMeasurement } from "@uaeaf/content/athletics";
import { MoveButtons, WarningNote, moved } from "./discipline-parts";
import { RecordsFields } from "./records-fields";

/**
 * Adding a competition to a discipline, and changing one (dash-03).
 *
 * -- What is not editable here ---------------------------------------------------
 *
 * The discipline. The approved form draws it as a choice, but the API keeps a
 * competition inside its discipline and has no route that moves one, so it
 * is shown — disabled, with the reason — rather than offered and then
 * silently ignored.
 *
 * -- The youngest category -----------------------------------------------------
 *
 * Offered from the current season's stored age-category set, which is what
 * the API checks it against; "none" is `null`. A stored code the season no
 * longer has stays on the list, marked, so opening the form never changes
 * it; saving it is the API's `ageCategoryUnknown`, which names the codes the
 * season does have.
 *
 * -- Writes ---------------------------------------------------------------------
 *
 * Save writes the content. The "shown on the site" switch writes only to
 * the competition's visibility route, at once (`disciplines:Publish`; owner
 * Decision 1). Deleting is a secondary action behind the shared inline
 * confirmation (owner Decision 6). A refusal leaves every field as typed.
 * The competition is published with its discipline, so there is no
 * publishing panel here; the status card says so and links to it.
 */
export const CompetitionForm = ({
  discipline,
  competition,
  position,
  ageCategories,
  images: initialImages,
  canReadMedia,
  permissions,
  previewHref,
  locale,
}: {
  discipline: AdminDiscipline;
  competition: AdminCompetition | null;
  position: { at: number; of: number } | null;
  ageCategories: AgeCategoryChoices;
  images: readonly MediaAssetOption[];
  canReadMedia: boolean;
  permissions: DisciplinePermissions;
  previewHref: string | null;
  locale: "ar" | "en";
}) => {
  const t = useTranslations("Disciplines");
  const router = useRouter();
  const toast = useToast();
  const { busy, failure, setFailure, send, json } = useDisciplineWrite("competition");

  const creating = competition === null;
  const disciplineHref = `/athletics/disciplines/${discipline.id}/edit`;
  const [saved, setSaved] = useState<AdminCompetition | null>(competition);
  const [draft, setDraft] = useState<CompetitionDraft>(() => draftFromCompetition(competition));
  const [images, setImages] = useState<MediaAssetOption[]>([...initialImages]);
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [slugEdited, setSlugEdited] = useState(!creating);
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  /** Counts the edits made, so a save marks the form saved only when nothing
   *  was typed while it was in flight (CLAUDE.md §31). */
  const edits = useRef(0);

  useUnsavedGuard(dirty);

  const change = (next: (current: CompetitionDraft) => CompetitionDraft) => {
    edits.current += 1;
    setDirty(true);
    setFailure(null);
    setDraft(next);
  };

  const set = <K extends keyof CompetitionDraft>(key: K, value: CompetitionDraft[K]) =>
    change((current) => {
      const next = { ...current, [key]: value };
      // The address follows the English name until the editor writes one.
      if (key === "nameEn" && !slugEdited) next.slug = suggestSlug(String(value));
      return next;
    });

  const problems = competitionProblems(draft);
  const problem = (code: CompetitionProblem): string | null =>
    showErrors && problems.codes.includes(code) ? t(`competitionProblem.${code}`) : null;
  const disabled = !permissions.canUpdate || busy !== null;
  const name = localized({ ar: draft.nameAr, en: draft.nameEn }, locale);
  const disciplineName = localized(discipline.name, locale);

  // ── Save ──────────────────────────────────────────────────────────────────

  const save = async () => {
    // Judged at the press, from the draft as it is now.
    if (hasCompetitionProblems(competitionProblems(draft))) {
      setShowErrors(true);
      setFailure(t("fixBeforeSave"));
      return;
    }
    const sent = edits.current;
    const body = toCompetitionBody(draft);
    const outcome = creating
      ? await send("save", `/api/admin/disciplines/${discipline.id}/competitions`, json(body))
      : await send("save", `/api/admin/disciplines/${discipline.id}/competitions/${saved?.id}`, json(body, "PATCH"));
    if (!outcome.ok) return;

    if (edits.current === sent) setDirty(false);
    setShowErrors(false);
    toast.show({
      tone: "success",
      title: t(creating ? "competitionCreatedToast" : "competitionSavedToast"),
      description: name,
      source: "api",
      dedupeKey: `competitions:${creating ? "created" : "saved"}`,
    });
    if (creating) {
      const id = createdCompetitionId(outcome.body, draft.slug);
      router.push(id ? `/athletics/disciplines/${discipline.id}/competitions/${id}/edit` : disciplineHref);
      return;
    }
    const stored = toAdminDiscipline(outcome.body)?.competitions.find((entry) => entry.id === saved?.id);
    if (stored) setSaved(stored);
  };

  const setVisible = async (value: boolean) => {
    // Read at the press: the saved competition as it stands now.
    if (!saved || !permissions.canPublish) return;
    const outcome = await send(
      "visible",
      `/api/admin/disciplines/${discipline.id}/competitions/${saved.id}/visibility`,
      json({ isVisible: value }, "PATCH"),
    );
    if (!outcome.ok) return;
    const stored = toAdminDiscipline(outcome.body)?.competitions.find((entry) => entry.id === saved.id);
    setSaved((current) => (current ? { ...current, isVisible: stored?.isVisible ?? value } : current));
    toast.show({
      tone: "success",
      title: t(value ? "isVisibleOnToast" : "isVisibleOffToast"),
      description: name,
      source: "api",
      dedupeKey: "competitions:visible",
    });
  };

  const remove = async () => {
    if (!saved) return;
    const outcome = await send("delete", `/api/admin/disciplines/${discipline.id}/competitions/${saved.id}`, {
      method: "DELETE",
    });
    setDeleting(false);
    if (!outcome.ok) return;
    setDirty(false);
    toast.show({ tone: "success", title: t("competitionDeletedToast"), description: name, source: "api", dedupeKey: "competitions:deleted" });
    router.push(disciplineHref);
  };

  const leave = () => {
    // Read now, so work typed after this handler was wired still counts.
    if (dirty) {
      setLeaving(true);
      return;
    }
    router.push(disciplineHref);
  };

  // ── Rules ─────────────────────────────────────────────────────────────────

  const setRules = (rules: RuleDraft[]) => set("rules", rules);
  const moveRule = (key: string, target: number) => {
    const next = moved(draft.rules, draft.rules.findIndex((rule) => rule.key === key), target);
    if (!next) return;
    setRules(next);
    setAnnouncement(t("ruleMovedTo", { position: target + 1 }));
  };

  // ── The youngest category's choices ───────────────────────────────────────

  const ageOptions = (() => {
    const none = { value: "", label: t("noMinCategoryOption") };
    const listed = ageCategories.status === "ready" ? ageCategories.options : [];
    const options = listed.map((option) => ({
      value: option.code,
      label: t("categoryOption", { name: localized(option.name, locale), code: option.code }),
    }));
    const stored = saved?.minAgeCategoryCode;
    if (stored && !listed.some((option) => option.code === stored)) {
      options.push({
        value: stored,
        label: ageCategories.status === "hidden" ? stored : t("categoryNotInSeason", { code: stored }),
      });
    }
    return [none, ...options];
  })();

  const ageHint =
    ageCategories.status === "ready"
      ? t("minCategoryHint")
      : ageCategories.status === "noSet"
        ? t("minCategoryNoSet")
        : t("minCategoryHidden");

  const toggleGender = (gender: CompetitionGender, on: boolean) =>
    set(
      "genders",
      COMPETITION_GENDERS.filter((entry) => (entry === gender ? on : draft.genders.includes(entry))),
    );

  const addImage = (image: MediaAssetOption) => setImages((current) => [image, ...current]);
  const slugPreview = `/athletics/disciplines/${discipline.slug}#${draft.slug || "…"}`;

  return (
    <div className="flex flex-col gap-5">
      <Link href={disciplineHref} className={`${BUTTON_GHOST} w-fit gap-1.5`}>
        <UiIcon name="chevron-right" className="size-[var(--icon-size-xs)] rotate-180 rtl:rotate-0" />
        {t("backToDiscipline", { name: disciplineName })}
      </Link>

      <StickyFormActions
        status={
          showErrors && problems.codes.length > 0
            ? t(`competitionProblem.${problems.codes[0]}`)
            : dirty
              ? t("unsaved")
              : t("formReady")
        }
        statusProps={{ "aria-live": "polite" }}
      >
        <Button variant="ghost" onClick={leave}>
          {t("cancel")}
        </Button>
        {previewHref && saved ? (
          <a href={previewHref} target="_blank" rel="noreferrer" className={BUTTON_SECONDARY}>
            {t("preview")}
          </a>
        ) : null}
        {permissions.canUpdate ? (
          <Button loading={busy === "save"} disabled={busy !== null && busy !== "save"} onClick={() => void save()}>
            {creating ? t("createCompetition") : t("saveChanges")}
          </Button>
        ) : null}
      </StickyFormActions>

      {leaving ? (
        <InlineConfirm
          message={t("leaveConfirmBody")}
          confirmLabel={t("leaveConfirmLeave")}
          cancelLabel={t("leaveConfirmStay")}
          onConfirm={() => {
            setLeaving(false);
            setDirty(false);
            router.push(disciplineHref);
          }}
          onCancel={() => setLeaving(false)}
        />
      ) : null}

      <WriteFailure message={failure} />

      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-3 xl:items-start">
        <div className="flex flex-col gap-5 xl:col-span-2">
          <RequiredHint />

          <FormSection number={1} title={t("sectionCompetition")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="competition-discipline"
                label={t("disciplineLabel")}
                dir={locale === "ar" ? "rtl" : "ltr"}
                value={disciplineName}
                disabled
                readOnly
                hint={t("disciplineLockedHint")}
              />
              <TextField
                id="competition-slug"
                label={t("anchorLabel")}
                dir="ltr"
                value={draft.slug}
                required
                disabled={disabled}
                onChange={(event) => {
                  setSlugEdited(true);
                  set("slug", event.target.value.trim().toLowerCase());
                }}
                hint={slugPreview}
                error={problem("slugInvalid")}
              />
            </div>
            <BilingualField
              id="competition-name"
              labelAr={t("nameAr")}
              labelEn={t("nameEn")}
              valueAr={draft.nameAr}
              valueEn={draft.nameEn}
              onChangeAr={(value) => set("nameAr", value)}
              onChangeEn={(value) => set("nameEn", value)}
              required
              disabled={disabled}
              error={problem("nameRequired")}
            />
          </FormSection>

          <FormSection number={2} title={t("sectionMeasurement")}>
            <ChoiceCardGroup legend={t("measurementLegend")} columns={3}>
              {COMPETITION_MEASUREMENTS.map((measurement) => (
                <ChoiceCard<CompetitionMeasurement>
                  key={measurement}
                  name="competition-measurement"
                  value={measurement}
                  checked={draft.measurement === measurement}
                  onSelect={(value) => set("measurement", value)}
                  title={t(`measurement.${measurement}.title`)}
                  description={t(`measurement.${measurement}.body`)}
                  disabled={disabled}
                />
              ))}
            </ChoiceCardGroup>
            {problem("measurementRequired") ? (
              <p role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                {problem("measurementRequired")}
              </p>
            ) : null}
            <WarningNote>{t("measurementNote")}</WarningNote>
          </FormSection>

          <FormSection number={3} title={t("sectionWho")}>
            <fieldset className="flex flex-col gap-1" aria-describedby={problem("gendersRequired") ? "competition-genders-error" : undefined}>
              <legend className="mb-1 text-label font-medium text-[color:var(--color-text-secondary)]">
                {t("gendersLegend")}
              </legend>
              <div className="flex flex-wrap gap-x-6">
                {COMPETITION_GENDERS.map((gender) => (
                  <label
                    key={gender}
                    className="flex min-h-11 items-center gap-3 text-body-sm text-[color:var(--color-text-primary)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-[var(--opacity-disabled)]"
                  >
                    <input
                      type="checkbox"
                      checked={draft.genders.includes(gender)}
                      disabled={disabled}
                      onChange={(event) => toggleGender(gender, event.target.checked)}
                      className={`size-[var(--icon-size-xs)] accent-[color:var(--color-brand-primary)] ${FOCUS_RING}`}
                    />
                    {t(`gender.${gender}`)}
                  </label>
                ))}
              </div>
              {problem("gendersRequired") ? (
                <p id="competition-genders-error" role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                  {problem("gendersRequired")}
                </p>
              ) : null}
            </fieldset>
            <SelectField
              id="competition-min-age"
              label={t("minCategoryLabel")}
              options={ageOptions}
              value={draft.minAgeCategoryCode}
              disabled={disabled}
              hint={ageHint}
              onChange={(event) => set("minAgeCategoryCode", event.target.value)}
            />
          </FormSection>

          <FormSection number={4} title={t("sectionExplanation")}>
            <BilingualField
              id="competition-description"
              labelAr={t("explanationAr")}
              labelEn={t("explanationEn")}
              valueAr={draft.descriptionAr}
              valueEn={draft.descriptionEn}
              onChangeAr={(value) => set("descriptionAr", value)}
              onChangeEn={(value) => set("descriptionEn", value)}
              multiline
              disabled={disabled}
              hint={t("pairHint")}
              error={problem("descriptionPair")}
            />

            <div className="flex flex-col gap-3">
              <h4 className="text-label font-bold text-[color:var(--color-text-primary)]">{t("rulesTitle")}</h4>
              {draft.rules.length === 0 ? (
                <p className="text-body-sm text-[color:var(--color-text-secondary)]">{t("rulesEmpty")}</p>
              ) : null}
              <ol className="m-0 flex list-none flex-col gap-3 p-0">
                {draft.rules.map((rule, at) => {
                  const ruleName = t("ruleTitle", { position: at + 1 });
                  const incomplete = showErrors && problems.rules.has(rule.key);
                  return (
                    <li
                      key={rule.key}
                      aria-label={ruleName}
                      className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] p-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-label font-bold text-[color:var(--color-text-primary)]">{ruleName}</span>
                        <span className="flex items-center gap-0.5">
                          <MoveButtons
                            name={ruleName}
                            at={at}
                            count={draft.rules.length}
                            disabled={disabled}
                            onMove={(target) => moveRule(rule.key, target)}
                          />
                          <Button
                            variant="icon"
                            aria-label={t("removeRule", { position: at + 1 })}
                            title={t("removeRule", { position: at + 1 })}
                            disabled={disabled}
                            onClick={() => setRules(draft.rules.filter((entry) => entry.key !== rule.key))}
                          >
                            <UiIcon name="x" className="size-[var(--icon-size-sm)]" />
                          </Button>
                        </span>
                      </div>
                      <BilingualField
                        id={`competition-${rule.key}`}
                        labelAr={t("ruleAr")}
                        labelEn={t("ruleEn")}
                        valueAr={rule.ar}
                        valueEn={rule.en}
                        onChangeAr={(value) =>
                          setRules(draft.rules.map((entry) => (entry.key === rule.key ? { ...entry, ar: value } : entry)))
                        }
                        onChangeEn={(value) =>
                          setRules(draft.rules.map((entry) => (entry.key === rule.key ? { ...entry, en: value } : entry)))
                        }
                        disabled={disabled}
                        error={incomplete ? t("competitionProblem.ruleIncomplete") : null}
                      />
                    </li>
                  );
                })}
              </ol>
              <div>
                <Button
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => setRules([...draft.rules, { key: newRuleKey(), ar: "", en: "" }])}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <UiIcon name="plus" className="size-[var(--icon-size-xs)]" />
                    {t("addRule")}
                  </span>
                </Button>
              </div>
              <p className="sr-only" aria-live="polite">
                {announcement}
              </p>
            </div>
          </FormSection>

          <FormSection number={5} title={t("sectionImage")}>
            <MediaPicker
              label={t("imageLabel")}
              value={draft.imageId}
              images={images}
              canRead={canReadMedia}
              disabled={disabled}
              locale={locale}
              minSourcePx={900}
              onChange={(id) => set("imageId", id)}
              onUploaded={addImage}
            />
            <p className="text-caption text-[color:var(--color-text-muted)]">{t("coverHint")}</p>
          </FormSection>

          <FormSection number={6} title={t("sectionRecords")}>
            <RecordsFields
              records={draft.records}
              problems={problems.records}
              showErrors={showErrors}
              disabled={disabled}
              onChange={(records) => set("records", records)}
            />
          </FormSection>
        </div>

        <aside className="flex flex-col gap-5">
          {saved ? (
            <SettingsCard title={t("statusTitle")} as="h3">
              <div className="flex flex-col gap-3">
                {permissions.canPublish ? null : <WarningNote>{t("needsPublishNote")}</WarningNote>}
                <SwitchField
                  id="competition-visible"
                  label={t("switchVisible")}
                  checked={saved.isVisible}
                  disabled={!permissions.canPublish || busy !== null}
                  onChange={(checked) => void setVisible(checked)}
                  hint={t("switchImmediate")}
                />
                {position ? (
                  <dl className="m-0 flex justify-between gap-3 text-body-sm">
                    <dt className="text-[color:var(--color-text-secondary)]">{t("orderInDiscipline")}</dt>
                    <dd className="m-0 font-bold text-[color:var(--color-text-primary)]">
                      {t("orderOf", { at: position.at, of: position.of })}
                    </dd>
                  </dl>
                ) : null}
                {discipline.updatedAt ? (
                  <p className="text-caption text-[color:var(--color-text-muted)]">
                    {t("lastEdited", { date: formatSeasonDay(discipline.updatedAt, locale) })}
                  </p>
                ) : null}
                <p className="text-caption text-[color:var(--color-text-muted)]">
                  {t("publishedWithDiscipline")}{" "}
                  <Link href={disciplineHref} className="text-[color:var(--color-text-link)] underline underline-offset-4">
                    {disciplineName}
                  </Link>
                </p>
                {permissions.canUpdate ? (
                  deleting ? (
                    <InlineConfirm
                      message={t("deleteCompetitionConfirm", { name })}
                      confirmLabel={t("deleteCompetitionYes")}
                      cancelLabel={t("deleteCompetitionNo")}
                      busy={busy === "delete"}
                      onConfirm={() => void remove()}
                      onCancel={() => setDeleting(false)}
                    />
                  ) : (
                    <Button variant="ghost" disabled={busy !== null} onClick={() => setDeleting(true)}>
                      {t("deleteCompetition")}
                    </Button>
                  )
                ) : null}
              </div>
            </SettingsCard>
          ) : (
            <SettingsCard title={t("statusTitle")} as="h3">
              <p className="text-caption text-[color:var(--color-text-muted)]">{t("competitionNewStatus")}</p>
            </SettingsCard>
          )}
        </aside>
      </div>
    </div>
  );
};

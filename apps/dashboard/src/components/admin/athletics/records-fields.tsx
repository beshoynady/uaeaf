"use client";

import { useTranslations } from "next-intl";
import { BilingualField } from "@/components/admin/bilingual-field";
import { TextField } from "@/components/auth/text-field";
import { RECORD_MARK_MAX, slotKey } from "@/lib/admin/athletics/competition-draft";
import type { RecordDraft, RecordProblem } from "@/lib/admin/athletics/competition-draft";

/**
 * The competition's records (owner Decision 3): the World and the National
 * (Emirati) record, for men and for women — four fixed slots, each optional.
 *
 * Replaces the approved form's note that the national record "will appear
 * once the records system is built" (the owner removed that text). A slot
 * left wholly empty is no record; one started needs its mark and the
 * athlete's name in both languages. Problems are judged at the save press
 * and printed under the slot they belong to.
 *
 * PENDING FIGMA BACK-SYNC: dash-03 draws no record fields.
 */
export const RecordsFields = ({
  records,
  problems,
  showErrors,
  disabled,
  onChange,
}: {
  records: RecordDraft[];
  problems: ReadonlyMap<string, RecordProblem>;
  showErrors: boolean;
  disabled: boolean;
  onChange: (records: RecordDraft[]) => void;
}) => {
  const t = useTranslations("Disciplines");

  const update = (key: string, patch: Partial<RecordDraft>) =>
    onChange(records.map((record) => (slotKey(record) === key ? { ...record, ...patch } : record)));

  return (
    <div className="flex flex-col gap-5">
      <p className="text-caption text-[color:var(--color-text-muted)]">{t("recordsHint")}</p>
      {records.map((record) => {
        const key = slotKey(record);
        const id = `record-${record.scope}-${record.gender}`.toLowerCase();
        const problem = showErrors ? problems.get(key) : undefined;
        const title = t("recordSlot", { scope: t(`scope.${record.scope}`), gender: t(`gender.${record.gender}`) });
        return (
          <fieldset
            key={key}
            aria-describedby={problem ? `${id}-problem` : undefined}
            className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] p-4"
          >
            <legend className="px-1 text-label font-bold text-[color:var(--color-text-primary)]">{title}</legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id={`${id}-mark`}
                label={t("recordMark")}
                dir="ltr"
                value={record.mark}
                maxLength={RECORD_MARK_MAX}
                disabled={disabled}
                hint={t("recordMarkHint")}
                aria-invalid={problem === "markRequired" || problem === "markTooLong" ? true : undefined}
                onChange={(event) => update(key, { mark: event.target.value })}
              />
              <TextField
                id={`${id}-date`}
                label={t("recordDate")}
                type="date"
                value={record.date}
                disabled={disabled}
                aria-invalid={problem === "dateInvalid" ? true : undefined}
                onChange={(event) => update(key, { date: event.target.value })}
              />
            </div>

            <BilingualField
              id={`${id}-athlete`}
              labelAr={t("recordAthleteAr")}
              labelEn={t("recordAthleteEn")}
              valueAr={record.athleteAr}
              valueEn={record.athleteEn}
              onChangeAr={(value) => update(key, { athleteAr: value })}
              onChangeEn={(value) => update(key, { athleteEn: value })}
              disabled={disabled}
            />

            <BilingualField
              id={`${id}-place`}
              labelAr={t("recordPlaceAr")}
              labelEn={t("recordPlaceEn")}
              valueAr={record.placeAr}
              valueEn={record.placeEn}
              onChangeAr={(value) => update(key, { placeAr: value })}
              onChangeEn={(value) => update(key, { placeEn: value })}
              disabled={disabled}
              hint={t("pairHint")}
            />

            <TextField
              id={`${id}-source`}
              label={t("recordSource")}
              type="url"
              dir="ltr"
              value={record.sourceUrl}
              disabled={disabled}
              hint={t("recordSourceHint")}
              aria-invalid={problem === "sourceInvalid" ? true : undefined}
              onChange={(event) => update(key, { sourceUrl: event.target.value })}
            />

            {problem ? (
              <p id={`${id}-problem`} role="alert" className="text-caption font-medium text-[color:var(--color-text-primary)]">
                {t(`recordProblem.${problem}`)}
              </p>
            ) : null}
          </fieldset>
        );
      })}
    </div>
  );
};

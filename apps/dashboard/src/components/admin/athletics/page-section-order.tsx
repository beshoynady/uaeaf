"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SwitchField } from "@/components/ui/switch-field";
import { UiIcon } from "@/lib/icons/ui-icons";
import type { AthleticsSectionKey } from "@/lib/admin/athletics/athletics-page-draft";
import { DragGrip, MoveButtons, moved } from "./discipline-parts";

/**
 * Section 3 of dash-06: which sections the page prints, and in what order.
 *
 * The hero is drawn first and fixed — «ثابت أعلى الصفحة · دايمًا ظاهر» — with
 * no handle, no move buttons and no switch: it is not a section key upstream
 * and can be neither hidden nor moved. The six others move by their handle
 * and, because a drag is pointer-only, by move buttons named for each row;
 * each move is announced. Each has a "shown" switch.
 *
 * The clubs section cannot be switched on until the clubs data exists (plan
 * §2 Decision 2, «مقفول من الداشبورد لحد وقتها»): its switch is disabled, with
 * the reason beside it. One way only — a draft that somehow shows it can still
 * hide it — so the refused state is unreachable rather than remembered
 * (CLAUDE.md §31 item 2).
 *
 * Both the order and the hidden set are content (api-contracts §5): they
 * change the draft, are saved with it, and reach the site when it is
 * published — unlike the activation bar, nothing here takes effect at once.
 */
/** Waits for the clubs screen and map (Phase 2). */
const LOCKED_SECTION: AthleticsSectionKey = "clubs";

export const PageSectionOrder = ({
  order,
  hidden,
  disabled,
  onChange,
}: {
  order: AthleticsSectionKey[];
  hidden: AthleticsSectionKey[];
  disabled: boolean;
  onChange: (next: { order?: AthleticsSectionKey[]; hidden?: AthleticsSectionKey[] }) => void;
}) => {
  const t = useTranslations("AthleticsPage");
  const [dragKey, setDragKey] = useState<AthleticsSectionKey | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const moveTo = (key: AthleticsSectionKey, target: number) => {
    const next = moved(order, order.indexOf(key), target);
    if (!next) return;
    onChange({ order: next });
    setAnnouncement(t("sectionMovedTo", { name: t(`section.${key}.name`), position: target + 2 }));
  };

  const ROW =
    "flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] px-3 py-2";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-[color:var(--color-text-muted)]">{t("sectionsDragHint")}</p>

      <div className={`${ROW} bg-[color:var(--color-surface-sunken)]`}>
        <span aria-hidden="true" className="w-6" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm font-bold text-[color:var(--color-text-primary)]">{t("section.hero.name")}</span>
          <span className="text-caption text-[color:var(--color-text-secondary)]">{t("section.hero.source")}</span>
        </span>
        <span className="inline-flex min-h-6 items-center rounded-[var(--radius-full)] bg-[color:var(--color-surface-raised)] px-2.5 text-caption font-medium text-[color:var(--color-text-secondary)]">
          {t("heroAlwaysShown")}
        </span>
      </div>

      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {order.map((key, at) => {
          const name = t(`section.${key}.name`);
          const locked = key === LOCKED_SECTION && hidden.includes(key);
          return (
            <li
              key={key}
              onDragOver={(event) => {
                if (dragKey) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragKey) moveTo(dragKey, at);
                setDragKey(null);
              }}
              className={`${ROW} ${dragKey === key ? "bg-[color:var(--color-surface-sunken)]" : ""}`}
            >
              <DragGrip disabled={disabled} onStart={() => setDragKey(key)} onEnd={() => setDragKey(null)} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-sm font-bold text-[color:var(--color-text-primary)]">{name}</span>
                <span className="text-caption text-[color:var(--color-text-secondary)]">{t(`section.${key}.source`)}</span>
              </span>
              <MoveButtons
                name={name}
                at={at}
                count={order.length}
                disabled={disabled}
                onMove={(target) => moveTo(key, target)}
              />
              <SwitchField
                id={`athletics-section-${key}`}
                label={t("sectionShownNamed", { name })}
                labelHidden
                checked={!hidden.includes(key)}
                disabled={disabled || locked}
                hint={locked ? t("clubsLockedHint") : undefined}
                onChange={(shown) =>
                  onChange({ hidden: shown ? hidden.filter((entry) => entry !== key) : [...hidden, key] })
                }
              />
            </li>
          );
        })}
      </ol>

      <p className="flex gap-2 rounded-[var(--radius-md)] bg-[color:var(--color-surface-sunken)] px-3 py-2.5 text-caption text-[color:var(--color-text-secondary)]">
        <UiIcon name="circle-alert" className="mt-0.5 size-[var(--icon-size-xs)] shrink-0" />
        <span>{t("sectionsNote")}</span>
      </p>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
};

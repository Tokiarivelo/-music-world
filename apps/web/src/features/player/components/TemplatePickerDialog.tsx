"use client";

import { useEffect, useMemo, useState } from "react";
import { WorldPlanPicker } from "@/features/world-view";
import type { PlanId } from "@/engine/base-plan";
import { useT } from "@/i18n";
import { writeChoiceToUrl } from "../lib/choice-url";
import type { TemplateChoiceState } from "../hooks/use-template-choice";

interface TemplatePickerDialogProps {
  choice: TemplateChoiceState;
  /** Called once a template is picked and the song must start again with it. */
  onReplay(): void;
  onClose(): void;
}

/** Over the 3D view: pick another world and the ground plan its objects stand on (two carousels of 3D miniatures), then play the same song again from the start. */
export function TemplatePickerDialog({ choice, onReplay, onClose }: TemplatePickerDialogProps) {
  const t = useT("player");
  const [picked, setPicked] = useState(choice.template.id);
  const [plan, setPlan] = useState<PlanId | null>(choice.plan);
  const worlds = useMemo(() => choice.templates.map((tpl) => ({ id: tpl.id, template: tpl })), [choice.templates]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const replay = () => {
    choice.selectTemplate(picked);
    choice.selectPlan(plan);
    writeChoiceToUrl(picked, plan);
    onReplay();
    onClose();
  };
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
      <section role="dialog" aria-modal="true" aria-label={t("picker.title")} className="flex max-h-full w-full max-w-5xl flex-col gap-3 rounded-2xl border border-white/15 bg-[var(--mw-bg)] p-4">
        <h2 className="text-xl font-semibold text-[var(--mw-primary-text)]">{t("picker.title")}</h2>
        <div className="overflow-y-auto">
          <WorldPlanPicker worlds={worlds} worldId={picked} onWorld={setPicked} plan={plan} onPlan={setPlan} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-white/30 px-4 py-2 text-sm">
            {t("picker.cancel")}
          </button>
          <button type="button" onClick={replay} className="rounded-full bg-[var(--mw-secondary)] px-6 py-2 text-sm font-medium text-black">
            {t("picker.replay")}
          </button>
        </div>
      </section>
    </div>
  );
}

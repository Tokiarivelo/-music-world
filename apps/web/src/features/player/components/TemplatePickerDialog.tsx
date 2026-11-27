"use client";

import { useEffect, useState } from "react";
import { TemplateThumbnail } from "@/features/template-store";
import { useT } from "@/i18n";
import type { TemplateChoiceState } from "../hooks/use-template-choice";

interface TemplatePickerDialogProps {
  choice: TemplateChoiceState;
  /** Called once a template is picked and the song must start again with it. */
  onReplay(): void;
  onClose(): void;
}

/** Over the 3D view: pick another template for the same song and play it again from the start. */
export function TemplatePickerDialog({ choice, onReplay, onClose }: TemplatePickerDialogProps) {
  const t = useT("player");
  const [picked, setPicked] = useState(choice.template.id);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const replay = () => {
    choice.selectTemplate(picked);
    onReplay();
    onClose();
  };
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
      <section role="dialog" aria-modal="true" aria-label={t("picker.title")} className="flex max-h-full w-full max-w-3xl flex-col gap-3 rounded-2xl border border-white/15 bg-[var(--mw-bg)] p-4">
        <h2 className="text-xl font-semibold text-[var(--mw-primary)]">{t("picker.title")}</h2>
        <div className="grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
          {choice.templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              aria-pressed={picked === tpl.id}
              onClick={() => setPicked(tpl.id)}
              className={`flex flex-col gap-1 rounded-lg border p-2 text-left ${picked === tpl.id ? "border-[var(--mw-primary)] bg-white/10" : "border-white/10 bg-white/5"}`}
            >
              <TemplateThumbnail template={tpl} />
              <span className="text-sm font-medium">{tpl.name}</span>
            </button>
          ))}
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

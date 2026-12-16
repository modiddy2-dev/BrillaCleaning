"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Copy } from "@/lib/i18n";
import type { Lang } from "@/lib/rules";

export function ScheduleSync({
  syncedAt,
  error,
  calendarWarning,
  lang,
  text,
}: {
  syncedAt: string | null;
  error: "unconfigured" | "sheet" | null;
  calendarWarning: boolean;
  lang: Lang;
  text: Copy;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const when = syncedAt
    ? new Intl.DateTimeFormat(lang === "es" ? "es-MX" : "en-US", {
        timeZone: "America/Chicago",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(syncedAt))
    : null;
  const problem = error === "unconfigured" ? text.sheetUnconfigured : error === "sheet" ? text.sheetFailed : calendarWarning ? text.calendarUnread : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dark-border bg-dark-elevated px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm text-slate-200">
          {when ? `${text.lastSynced} ${when}` : text.notSynced}
        </p>
        <p className={`mt-1 text-xs ${problem ? "text-amber-200" : "text-slate-500"}`}>{problem ?? text.sheetSource}</p>
        {problem && !error ? <p className="mt-1 text-xs text-slate-500">{text.sheetSource}</p> : null}
      </div>
      <button
        type="button"
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-500 px-4 text-sm font-bold text-black disabled:opacity-60"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? text.refreshing : text.refresh}
      </button>
    </div>
  );
}

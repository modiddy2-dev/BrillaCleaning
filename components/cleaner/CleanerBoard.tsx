import type { ReactNode } from "react";
import { ScheduleSync } from "@/components/ScheduleSync";
import { formatHours, formatMoney } from "@/lib/format";
import { copy, typeLabel } from "@/lib/i18n";
import type { CleanerWeek } from "@/lib/schedule";
import { addDays, formatDay, formatTimeRange, visibleTip, type Lang } from "@/lib/rules";

export function CleanerBoard({ view, lang, afterGlance }: { view: CleanerWeek; lang: Lang; afterGlance?: ReactNode }) {
  const text = copy(lang);
  const pay = view.pay;
  const payLabel = !pay.ownerNoWage ? formatMoney(pay.total) : pay.total != null && pay.total > 0 ? formatMoney(pay.total) : text.ownerNoWage;
  return (
    <div className="mx-auto w-full max-w-lg space-y-4 px-4 py-4">
      <ScheduleSync syncedAt={view.syncedAt} error={view.scheduleError} calendarWarning={view.calendarWarning} lang={lang} text={text} />
      <section className="rounded-3xl border border-dark-border p-4 glass-panel">
        <p className="text-sm font-bold uppercase tracking-wide text-brand-400">{view.cleaner}</p>
        <p className="mt-1 text-sm text-slate-400">{formatDay(view.weekStart, lang)} – {formatDay(addDays(view.weekStart, 6), lang)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Glance label={text.hours} value={formatHours(view.hours)} />
          <Glance label={text.myPay} value={payLabel} />
        </div>
      </section>
      {afterGlance}

      {view.jobs.length === 0 ? <p className="rounded-2xl border border-dark-border bg-dark-surface p-4 text-base text-slate-400">{text.free}</p> : null}
      <div className="space-y-3">
        {view.jobs.map((job) => (
          <article
            key={`${job.date}-${job.start}-${job.property}`}
            className={`rounded-2xl border p-4 ${job.sameDay ? "border-rose-400/80 bg-rose-500/10" : job.type === "turnover" ? "border-brand-500/60 bg-brand-500/10" : "border-dark-border bg-dark-elevated"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-400">{formatDay(job.date, lang)}</p>
              {job.sameDay ? <Badge tone="danger">{text.sameDay}</Badge> : job.moved ? <Badge>{text.moved}</Badge> : job.type === "turnover" ? <Badge>{text.turnover}</Badge> : null}
            </div>
            <h2 className="mt-2 text-xl font-semibold leading-tight text-white">{job.property}</h2>
            <p className="mt-1 font-mono text-lg text-brand-100">{formatTimeRange(job.start, job.end)}</p>
            {job.address ? (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(job.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${text.directions}: ${job.address}`}
                className="mt-3 inline-flex items-start gap-1.5 break-words text-base leading-6 text-slate-200 underline decoration-white/30 underline-offset-2"
              >
                <MapPin />
                {job.address}
              </a>
            ) : null}
            <p className="mt-2 text-base text-slate-300">
              {job.teammates.length ? `${text.with}: ${job.teammates.join(", ")}` : text.alone}
            </p>
            {!pay.ownerNoWage ? <p className="mt-3 font-mono text-lg text-white">{formatMoney(job.pay)}</p> : null}
            {visibleTip(job.tip) != null ? (
              <p className="mt-2 inline-flex rounded-full border border-brand-500/40 bg-brand-500/15 px-2.5 py-1 text-sm font-semibold text-brand-100">
                +{formatMoney(job.tip)} {text.tipWord}
              </p>
            ) : null}
            {job.note ? <p className="mt-2 break-words text-sm leading-5 text-slate-400">{job.note}</p> : null}
            <p className="sr-only">{typeLabel(job.type, lang)}</p>
          </article>
        ))}
      </div>
      {view.estimateNote ? <p className="text-sm leading-5 text-slate-400">{text.estimate}</p> : null}

      <WeekPay pay={pay} text={text} />
    </div>
  );
}

function WeekPay({ pay, text }: { pay: CleanerWeek["pay"]; text: ReturnType<typeof copy> }) {
  const tips = pay.tips ?? 0;
  const gas = pay.ownerNoWage ? 0 : pay.gas;
  const total = pay.total ?? 0;
  if (pay.ownerNoWage && tips <= 0) return null;
  return (
    <section className="rounded-3xl border border-dark-border bg-dark-elevated p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{text.estimatedWeek}</p>
      <p className="mt-1 font-mono text-3xl text-white">{formatMoney(total)}</p>
      {tips > 0 ? <p className="mt-2 text-base text-brand-100">{text.tips} <span className="font-mono">{formatMoney(tips)}</span></p> : null}
      {gas > 0 ? <p className="mt-1 text-base text-slate-200">{text.gasLabel} <span className="font-mono">{formatMoney(gas)}</span></p> : null}
    </section>
  );
}

function Glance({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-dark-border bg-dark-elevated p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-words font-mono text-3xl leading-none text-white">{value}</p>
    </div>
  );
}

function MapPin() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-brand-100">
      <path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
    </svg>
  );
}

function Badge({ children, tone = "gold" }: { children: string; tone?: "gold" | "danger" }) {
  const toneClass = tone === "danger" ? "border-rose-400/60 bg-rose-500/20 text-rose-100" : "border-brand-500/40 bg-brand-500/15 text-brand-100";
  return <span className={`rounded-full border px-2 py-1 text-xs font-bold uppercase tracking-wide ${toneClass}`}>{children}</span>;
}

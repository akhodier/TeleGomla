import { isStale, postedLabel, productSource, type SourceFields } from "@/lib/source";

/** "من قناة X · نزل على القناة ٣ ديسمبر (من ٤ أيام) · البوست الأصلي" */
export function SourceLine({ p, dealerName, className = "text-xs text-ink/60" }: { p: SourceFields; dealerName?: string | null; className?: string }) {
  const s = productSource(p, dealerName);
  const posted = postedLabel(s.postedAt);
  return (
    <span className={className}>
      {s.onPlatform ? "التاجر: " : "من قناة "}
      {s.channelUrl ? (
        <a href={s.channelUrl} target="_blank" rel="noreferrer" className="underline">{s.name}</a>
      ) : (
        <b className="font-medium">{s.name}</b>
      )}
      {posted && (
        <>
          {" · نزل على القناة "}
          <span className={isStale(s.postedAt) ? "text-danger" : undefined}>{posted}</span>
        </>
      )}
      {s.postUrl && (
        <>
          {" · "}
          <a href={s.postUrl} target="_blank" rel="noreferrer" className="underline">البوست الأصلي</a>
        </>
      )}
    </span>
  );
}

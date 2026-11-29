"use client";

import { useActionState } from "react";
import { importChannel, refreshChannel, removeChannel, type ImportState } from "./actions";

function Result({ state }: { state: ImportState }) {
  if (!state) return null;
  return state.error ? <p className="text-sm text-red-600">{state.error}</p> : <p className="text-sm text-emerald-700">{state.message}</p>;
}

export function ImportForm() {
  const [state, action, pending] = useActionState(importChannel, null);
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <input name="link" required placeholder="https://t.me/channel_name" dir="ltr" className="input" />
        <button className="btn whitespace-nowrap" disabled={pending}>{pending ? "بنقرا القناة..." : "استورد"}</button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function ChannelRow({
  channel,
  oldest,
}: {
  channel: { username: string; title: string | null; photo_url: string | null; last_checked_at: string | null };
  oldest: number | null;
}) {
  const [state, run, running] = useActionState(
    (_: ImportState, fd: FormData) => refreshChannel(channel.username, fd.get("older") ? oldest : null),
    null,
  );
  return (
    <div className="card p-2 space-y-1">
      <div className="flex items-center gap-2 flex-wrap text-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {channel.photo_url && <img src={channel.photo_url} alt="" className="h-9 w-9 rounded-full object-cover" />}
        <div className="flex-1">
          <div className="font-semibold">{channel.title ?? channel.username}</div>
          <a href={`https://t.me/${channel.username}`} target="_blank" rel="noreferrer" className="text-xs text-stone-500" dir="ltr">
            @{channel.username}
          </a>
        </div>
        <form action={run}>
          <button className="btn-outline text-xs" disabled={running}>{running ? "..." : "هات الجديد"}</button>
        </form>
        {oldest && (
          <form action={run}>
            <input type="hidden" name="older" value="1" />
            <button className="btn-outline text-xs" disabled={running}>بوستات أقدم</button>
          </form>
        )}
        <form action={removeChannel.bind(null, channel.username)}>
          <button className="btn-outline text-xs text-red-600">شيل القناة</button>
        </form>
      </div>
      <Result state={state} />
    </div>
  );
}

import "server-only";

const API = () => process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org"; // override for local tests
// Trim, and drop a pasted "bot" prefix, so a token copied with extra spaces or as "bot123:ABC" still works.
const token = () => (process.env.TELEGRAM_BOT_TOKEN ?? "").trim().replace(/^bot(?=\d)/, "");
const base = () => `${API()}/bot${token()}`;

export interface TgPhotoSize { file_id: string; file_unique_id: string; width: number; height: number }
export interface TgMessage {
  message_id: number;
  /** Unix time the message was sent */
  date?: number;
  chat: { id: number; type: string; title?: string };
  text?: string;
  caption?: string;
  photo?: TgPhotoSize[];
  media_group_id?: string;
  reply_to_message?: TgMessage;
  from?: { id: number; first_name?: string; username?: string };
  /** Set when the message was forwarded from a channel (Bot API 7.0+) */
  forward_origin?: { type: string; chat?: TgChat; message_id?: number; /** when the original post went up */ date?: number };
  /** Older forward fields, still sent alongside forward_origin */
  forward_from_chat?: TgChat;
  forward_from_message_id?: number;
  forward_date?: number;
}
export interface TgChat { id: number; type: string; title?: string; username?: string }
export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  channel_post?: TgMessage;
  edited_channel_post?: TgMessage;
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${base()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description}`);
  return json.result as T;
}

/** Downloads a Telegram file and returns its bytes. */
export async function downloadFile(fileId: string): Promise<{ bytes: ArrayBuffer; path: string }> {
  const file = await tg<{ file_path: string }>("getFile", { file_id: fileId });
  const res = await fetch(`${API()}/file/bot${token()}/${file.file_path}`);
  if (!res.ok) throw new Error(`Telegram file download failed: ${res.status}`);
  return { bytes: await res.arrayBuffer(), path: file.file_path };
}

export function sendMessage(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return tg("sendMessage", { chat_id: chatId, text, ...extra });
}

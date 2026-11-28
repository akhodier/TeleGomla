import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const ParsedPost = z.object({
  is_product: z.boolean().describe("false if the post is an announcement, greeting, or not a product for sale"),
  title: z.string().describe("Short Arabic product name, max 60 characters"),
  description: z
    .string()
    .describe("Clean Arabic description for end customers: no prices, no phone numbers, links, usernames, or 'contact us' lines"),
  wholesale_price: z.number().nullable().describe("Wholesale price per piece in EGP, null if not stated"),
  suggested_price: z.number().nullable().describe("Retail/consumer price if the post states one, else null"),
  sizes: z.array(z.string()),
  colors: z.array(z.string()),
  category: z.string().describe("One of: fashion, shoes, bags, accessories, home, beauty, kids, electronics, other"),
});
export type ParsedPost = z.infer<typeof ParsedPost>;

const SYSTEM = `You read product posts from Egyptian wholesale dealers' Telegram channels (often Egyptian Arabic, emojis, prices like "السعر ١٥٠" or "جملة 150ج").
Extract the product details. Convert Arabic-Indic digits to numbers. The wholesale price is the dealer's price (جملة / سعر التاجر); if only one price is given, treat it as wholesale.
Never invent prices, sizes, or colors that the post does not state.
The description is shown to end customers of resellers, so it must never contain any price (especially the wholesale price), phone numbers, usernames, links, or "للطلب كلم/تواصل" lines.`;

/** Drops lines a customer must not see: prices, contacts, links. */
export function cleanDescription(text: string) {
  const western = (l: string) => l.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return text
    .split("\n")
    .filter((l) => !/(سعر|جمل[ةه]|price|ج\.?م|جنيه|EGP|\bLE\b|للطلب|تواصل|كلم|واتس|whats|t\.me|https?:|@\w)/i.test(l))
    .filter((l) => !/\d{2,}\s*(ج|ج\.م|جنيه)?\s*$/.test(western(l)) || /مقاس|size|سم|cm/i.test(l))
    .map((l) => l.replace(/\+?2?01[0-9]{9}/g, "").trim())
    .filter(Boolean)
    .join("\n");
}

/** Fallback when no API key is configured: pick the first number that looks like a price. */
export function parseWithoutAi(caption: string): ParsedPost {
  const western = caption.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const priceMatch = western.match(/(?:سعر|جمله|جملة|السعر|price)[^0-9]{0,15}(\d{2,6})/i) ?? western.match(/(\d{2,6})\s*(?:ج|جنيه|EGP|LE)/i);
  const lines = caption.split("\n").map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] ?? "منتج";
  return {
    is_product: true,
    title: firstLine.slice(0, 60),
    description: cleanDescription(lines.slice(1).join("\n")),
    wholesale_price: priceMatch ? Number(priceMatch[1]) : null,
    suggested_price: null,
    sizes: [],
    colors: [],
    category: "fashion",
  };
}

export async function parsePost(caption: string): Promise<ParsedPost> {
  if (!caption.trim()) return { ...parseWithoutAi(""), title: "منتج بدون وصف" };
  if (!process.env.ANTHROPIC_API_KEY) return parseWithoutAi(caption);

  const client = new Anthropic();
  try {
    const response = await client.messages.parse({
      model: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low", format: zodOutputFormat(ParsedPost) },
      system: SYSTEM,
      messages: [{ role: "user", content: caption }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return parseWithoutAi(caption);
    return response.parsed_output;
  } catch (error) {
    console.error("parsePost failed, using fallback", error);
    return parseWithoutAi(caption);
  }
}

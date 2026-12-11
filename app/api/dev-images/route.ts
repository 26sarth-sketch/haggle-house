// TEMPORARY: generates the game's painted background scenes with a Gemini image model
// (via OpenRouter, server-side, so the key never leaves Vercel). Protected by a one-time
// token. This file is deleted right after the images are made.
export const maxDuration = 60;

export async function POST(req: Request) {
  const token = process.env.IMAGE_GEN_TOKEN;
  if (!token || req.headers.get("x-gen-token") !== token) return new Response("Forbidden", { status: 403 });
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return Response.json({ error: "no key" }, { status: 500 });

  const { prompt, model = "google/gemini-3.1-flash-image", aspect = "9:16" } = await req.json();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "Haggle House" },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: String(prompt).slice(0, 3000) }],
      modalities: ["image", "text"],
      image_config: { aspect_ratio: aspect },
    }),
  });
  const json = await res.json().catch(() => ({}));
  const msg = json.choices?.[0]?.message;
  const url: string | undefined = msg?.images?.[0]?.image_url?.url ?? msg?.images?.[0]?.url;
  if (!url) return Response.json({ error: json.error?.message ?? "no image returned", status: res.status, text: msg?.content?.slice?.(0, 200) }, { status: 502 });
  return Response.json({ dataUrl: url });
}

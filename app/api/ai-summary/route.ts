import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const STANDARD_MODEL = "google/gemma-4-26b-a4b-it:free";
const PRO_MODEL = "gpt-5.6-luna";

function sampleTranscript(value: string, maxLength = 100_000) {
  if (value.length <= maxLength) return value;
  const windows = 10;
  const windowLength = Math.floor(maxLength / windows);
  return Array.from({ length: windows }, (_, index) => {
    const start = Math.floor(index * (value.length - windowLength) / (windows - 1));
    return value.slice(start, start + windowLength);
  }).join("\n[…]\n");
}

function parseSummary(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const normalize = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.flatMap((item) => {
      if (typeof item === "string") return [item];
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const text = record.text ?? record.content ?? record.sentence;
        return typeof text === "string" ? [text] : [];
      }
      return [];
    });
    if (typeof value === "string") return value.split(/\n+|(?<=[.!?])\s+/);
    return [];
  };
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    const source = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).summary ?? (parsed as Record<string, unknown>).résumé ?? (parsed as Record<string, unknown>).resume
      : parsed;
    const structured = normalize(source).map((item) => item.replace(/^[-*\d.)\s]+/, "").trim()).filter((item) => item.length > 20).slice(0, 6);
    if (structured.length) return structured;
  } catch { /* Accept a plain-text response below. */ }
  return normalize(cleaned).map((item) => item.replace(/^[-*\d.)\s]+/, "").trim()).filter((item) => item.length > 20).slice(0, 6);
}

export async function POST(request: NextRequest) {
  let body: { transcript?: unknown; language?: unknown; tier?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 }); }
  const isPro = body.tier === "pro";
  if (isPro && !hasValidProPassword(body.password)) return NextResponse.json({ code: "PRO_UNAUTHORIZED" }, { status: 401 });
  const model = isPro ? PRO_MODEL : STANDARD_MODEL;
  const apiKey = isPro ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED" }, { status: 503 });
  if (typeof body.transcript !== "string" || !body.transcript.trim()) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 });

  const prompt = `Résume cette transcription en 4 à 6 phrases autonomes, factuelles et non redondantes, dans sa langue principale (${String(body.language || "français ou anglais")}). Couvre les thèmes essentiels et les conclusions. Retourne uniquement un JSON {"summary":["phrase 1","phrase 2"]}.\n\n${sampleTranscript(body.transcript)}`;
  try {
    const response = await fetch(isPro ? "https://api.openai.com/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: isPro ? {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      } : {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "http-referer": "https://nuage-video.estebanriu.chatgpt.site",
        "x-title": "Nuage vidéo",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        ...(isPro
          ? { reasoning_effort: "low", response_format: { type: "json_object" }, max_completion_tokens: 2400 }
          : { temperature: 0.2, max_tokens: 900, reasoning: { enabled: false } }),
      }),
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => null) as { error?: { code?: string; type?: string } } | null;
      return NextResponse.json({ code: "AI_UNAVAILABLE", providerStatus: response.status, providerCode: failure?.error?.code ?? failure?.error?.type ?? "unknown" }, { status: 502 });
    }
    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const summary = parseSummary(result.choices?.[0]?.message?.content ?? "");
    if (summary.length < 3) return NextResponse.json({ code: "INVALID_RESULT" }, { status: 502 });
    return NextResponse.json({ summary, model, tier: isPro ? "pro" : "standard" });
  } catch { return NextResponse.json({ code: "AI_UNAVAILABLE" }, { status: 502 }); }
}

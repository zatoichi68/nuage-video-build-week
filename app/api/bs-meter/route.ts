import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const STANDARD_MODEL = "google/gemma-4-26b-a4b-it:free";
const PRO_MODEL = "gpt-5.6-luna";

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { assessments?: unknown };
}

function sampleTranscript(value: string, maxLength = 100_000) {
  if (value.length <= maxLength) return value;
  const windows = 10;
  const windowLength = Math.floor(maxLength / windows);
  return Array.from({ length: windows }, (_, index) => {
    const start = Math.floor(index * (value.length - windowLength) / (windows - 1));
    return value.slice(start, start + windowLength);
  }).join("\n[…]\n");
}

export async function POST(request: NextRequest) {
  let body: { transcript?: unknown; concepts?: unknown; language?: unknown; tier?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 }); }

  const isPro = body.tier === "pro";
  if (isPro && !hasValidProPassword(body.password)) return NextResponse.json({ code: "PRO_UNAUTHORIZED" }, { status: 401 });

  const transcript = typeof body.transcript === "string" ? sampleTranscript(body.transcript) : "";
  const concepts = Array.isArray(body.concepts)
    ? [...new Set(body.concepts.filter((concept): concept is string => typeof concept === "string").map((concept) => concept.trim()).filter(Boolean))].slice(0, 45)
    : [];
  if (!transcript || concepts.length === 0) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 });

  const model = isPro ? PRO_MODEL : STANDARD_MODEL;
  const apiKey = isPro ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED" }, { status: 503 });

  const prompt = `Évalue le niveau de bullshit d'une transcription en ${String(body.language || "français ou anglais")}.
Pour ce produit, chaque concept du nuage compte comme une affirmation. Évalue exactement chaque concept dans le contexte de la transcription.

Marque isBs=true seulement si le propos associé au concept est principalement invérifiable, trompeur, pseudo-scientifique, exagéré, contradictoire avec la transcription, ou présenté avec une certitude sans appui. Une opinion clairement présentée comme telle, un nom propre, un sujet descriptif ou une affirmation étayée ne sont pas automatiquement du bullshit. En cas de doute, choisis false.

Retourne uniquement un JSON {"assessments":[{"word":"concept exact","isBs":true|false}]}.
Retourne une entrée pour chacun des ${concepts.length} concepts, sans modifier leur libellé et sans en ajouter.

Concepts:
${concepts.map((concept, index) => `${index}|${concept}`).join("\n")}

Transcription:
${transcript}`;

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
          ? { reasoning_effort: "low", response_format: { type: "json_object" }, max_completion_tokens: 2200 }
          : { temperature: 0.1, max_tokens: 1800, reasoning: { enabled: true } }),
      }),
    });
    if (!response.ok) return NextResponse.json({ code: "AI_UNAVAILABLE", providerStatus: response.status }, { status: 502 });
    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = parseJson(result.choices?.[0]?.message?.content ?? "");
    if (!Array.isArray(parsed.assessments)) return NextResponse.json({ code: "INVALID_RESULT" }, { status: 502 });

    const allowed = new Set(concepts);
    const assessments = new Map<string, boolean>();
    for (const item of parsed.assessments) {
      if (!item || typeof item !== "object") continue;
      const word = "word" in item && typeof item.word === "string" ? item.word.trim() : "";
      const isBs = "isBs" in item && typeof item.isBs === "boolean" ? item.isBs : null;
      if (allowed.has(word) && isBs !== null) assessments.set(word, isBs);
    }
    if (assessments.size !== concepts.length) return NextResponse.json({ code: "INVALID_RESULT" }, { status: 502 });

    const bsWords = concepts.filter((concept) => assessments.get(concept));
    const total = concepts.length;
    const bsCount = bsWords.length;
    return NextResponse.json({ bsCount, total, percentage: Math.round((bsCount / total) * 100), bsWords, model });
  } catch {
    return NextResponse.json({ code: "AI_UNAVAILABLE" }, { status: 502 });
  }
}

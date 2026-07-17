import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const STANDARD_MODEL = "google/gemma-4-26b-a4b-it:free";
const PRO_MODEL = "gpt-5.6-luna";
const BS_THRESHOLD = 40;

type InputConcept = { word: string; excerpts: string[] };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { assessments?: unknown };
}

function parseConcepts(value: unknown): InputConcept[] {
  if (!Array.isArray(value)) return [];
  const concepts = new Map<string, InputConcept>();
  for (const item of value) {
    const word = typeof item === "string"
      ? item.trim()
      : item && typeof item === "object" && "word" in item && typeof item.word === "string" ? item.word.trim() : "";
    if (!word || concepts.has(word)) continue;
    const excerpts = item && typeof item === "object" && "excerpts" in item && Array.isArray(item.excerpts)
      ? item.excerpts.filter((excerpt): excerpt is string => typeof excerpt === "string").map((excerpt) => excerpt.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 4)
      : [];
    concepts.set(word, { word, excerpts });
    if (concepts.size >= 45) break;
  }
  return [...concepts.values()];
}

export async function POST(request: NextRequest) {
  let body: { transcript?: unknown; concepts?: unknown; language?: unknown; tier?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 }); }

  const isPro = body.tier === "pro";
  if (isPro && !hasValidProPassword(body.password)) return NextResponse.json({ code: "PRO_UNAUTHORIZED" }, { status: 401 });

  const concepts = parseConcepts(body.concepts);
  if (concepts.length === 0 || concepts.some((concept) => concept.excerpts.length === 0)) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 });

  const model = isPro ? PRO_MODEL : STANDARD_MODEL;
  const apiKey = isPro ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED" }, { status: 503 });

  const prompt = `Évalue le niveau de bullshit de passages d'une transcription en ${String(body.language || "français ou anglais")}.
Pour ce produit, chaque concept du nuage compte comme une affirmation, mais tu dois juger les affirmations exprimées dans les extraits associés au concept, jamais le mot isolé.

Attribue un score bsScore de 0 à 100 selon cette grille:
- 0–19: description factuelle, citation attribuée ou propos appuyé dans les extraits;
- 20–39: opinion clairement présentée comme telle ou propos prudent;
- 40–59: spéculation, insinuation, généralisation ou causalité affirmée avec peu d'appui;
- 60–79: propos fortement exagéré, trompeur, contradictoire ou certitude sans preuve;
- 80–100: fabrication manifeste, pseudo-science ou affirmation extraordinaire sans aucun appui.
Ne vérifie pas la popularité de l'opinion: évalue sa précision, sa vérifiabilité et le niveau d'appui visible dans les extraits. Un nom propre n'est pas un motif pour mettre 0; juge ce qui est dit à son sujet.

Retourne uniquement un JSON {"assessments":[{"word":"concept exact","bsScore":0,"reason":"raison brève"}]}.
Retourne une entrée pour chacun des ${concepts.length} concepts, sans modifier leur libellé et sans en ajouter.

Concepts et extraits:
${concepts.map((concept, index) => `${index}|${concept.word}\n${concept.excerpts.map((excerpt) => `- ${excerpt}`).join("\n")}`).join("\n\n")}`;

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

    const allowed = new Set(concepts.map((concept) => concept.word));
    const assessments = new Map<string, { score: number; reason: string }>();
    for (const item of parsed.assessments) {
      if (!item || typeof item !== "object") continue;
      const word = "word" in item && typeof item.word === "string" ? item.word.trim() : "";
      const score = "bsScore" in item && typeof item.bsScore === "number" ? Math.max(0, Math.min(100, Math.round(item.bsScore))) : null;
      const reason = "reason" in item && typeof item.reason === "string" ? item.reason.trim().slice(0, 240) : "";
      if (allowed.has(word) && score !== null) assessments.set(word, { score, reason });
    }
    if (assessments.size !== concepts.length) return NextResponse.json({ code: "INVALID_RESULT" }, { status: 502 });

    const details = concepts.map((concept) => ({ word: concept.word, ...(assessments.get(concept.word) ?? { score: 0, reason: "" }) }));
    const bsWords = details.filter((item) => item.score >= BS_THRESHOLD).map((item) => item.word);
    const total = concepts.length;
    const bsCount = bsWords.length;
    return NextResponse.json({ bsCount, total, percentage: Math.round((bsCount / total) * 100), bsWords, details, threshold: BS_THRESHOLD, model });
  } catch {
    return NextResponse.json({ code: "AI_UNAVAILABLE" }, { status: 502 });
  }
}

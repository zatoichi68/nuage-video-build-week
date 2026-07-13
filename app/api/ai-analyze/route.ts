import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const STANDARD_MODEL = "google/gemma-4-26b-a4b-it:free";
const PRO_MODEL = "google/gemini-2.5-flash";

type Candidate = { word: string; count: number };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { concepts?: unknown; selectedWords?: unknown; summary?: unknown };
}

function sampleTranscript(value: string, maxLength = 120_000) {
  if (value.length <= maxLength) return value;
  const windows = 12;
  const windowLength = Math.floor(maxLength / windows);
  return Array.from({ length: windows }, (_, index) => {
    const start = Math.floor(index * (value.length - windowLength) / (windows - 1));
    return value.slice(start, start + windowLength);
  }).join("\n[…]\n");
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED", message: "L’analyse IA n’est pas configurée." }, { status: 503 });

  let body: { transcript?: unknown; candidates?: unknown; language?: unknown; tier?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST", message: "Requête IA invalide." }, { status: 400 }); }

  const isPro = body.tier === "pro";
  if (isPro && !hasValidProPassword(body.password)) {
    return NextResponse.json({ code: "PRO_UNAUTHORIZED", message: "Accès Pro non autorisé." }, { status: 401 });
  }
  const model = isPro ? PRO_MODEL : STANDARD_MODEL;

  const transcript = typeof body.transcript === "string" ? sampleTranscript(body.transcript) : "";
  const candidates = Array.isArray(body.candidates)
    ? body.candidates.filter((item): item is Candidate => Boolean(item && typeof item.word === "string" && typeof item.count === "number")).slice(0, 180)
    : [];
  if (!transcript || candidates.length < 10) return NextResponse.json({ code: "INVALID_REQUEST", message: "Transcription insuffisante." }, { status: 400 });

  const candidateList = candidates.map(({ word, count }, id) => `${id}|${word}|${count}`).join("\n");
  const minimumWordCount = Math.min(20, candidates.length);
  const requestedWordCount = Math.min(30, candidates.length);
  const prompt = `Tu analyses la transcription d'une vidéo en ${String(body.language || "français ou anglais")}.
Retourne uniquement un objet JSON avec:
- "concepts": exactement ${requestedWordCount} objets {"id": number, "relevance": number}. "id" doit être un identifiant de la liste candidate. "relevance" va de 0 à 100 et mesure l'importance du concept pour comprendre la vidéo. Privilégie les sujets, noms, objets, lieux, œuvres et idées spécifiques. Écarte strictement les tics de langage, verbes génériques et termes vagues. Ne retourne aucun libellé, uniquement les identifiants.
Mots candidats au format id|libellé|occurrences:
${candidateList}

Transcription:
${transcript}`;

  const attempts: Array<{ model: string; status?: number; reason: string }> = [];
  for (const selectedModel of [model]) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "http-referer": "https://nuage-video.estebanriu.chatgpt.site",
          "x-title": "Nuage vidéo",
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.15,
          max_tokens: 1200,
          reasoning: { enabled: false },
        }),
      });
      if (!response.ok) {
        const failure = await response.text();
        attempts.push({ model: selectedModel, status: response.status, reason: failure.slice(0, 180) });
        continue;
      }
      const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = result.choices?.[0]?.message?.content;
      if (!content) { attempts.push({ model: selectedModel, reason: "empty_content" }); continue; }
      const parsed = parseJson(content);
      const allowed = new Set(candidates.map((item) => item.word));
      const rawConcepts: unknown[] = Array.isArray(parsed.concepts)
        ? parsed.concepts
        : Array.isArray(parsed.selectedWords) ? parsed.selectedWords.map((word, index) => ({ word, relevance: 100 - index })) : [];
      const seen = new Set<string>();
      const concepts = rawConcepts.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const id = "id" in item && typeof item.id === "number" && Number.isInteger(item.id) ? item.id : -1;
        const word = id >= 0 && id < candidates.length
          ? candidates[id].word
          : "word" in item && typeof item.word === "string" ? item.word : "";
        if (!allowed.has(word) || seen.has(word)) return [];
        seen.add(word);
        const value = "relevance" in item && typeof item.relevance === "number" ? item.relevance : 50;
        return [{ word, relevance: Math.max(0, Math.min(100, Math.round(value))) }];
      }).sort((a, b) => b.relevance - a.relevance).slice(0, 30);
      if (concepts.length >= minimumWordCount) return NextResponse.json({ concepts, summary: [], model: selectedModel, tier: isPro ? "pro" : "standard" });
      attempts.push({ model: selectedModel, reason: `invalid_result:${concepts.length}_concepts` });
    } catch (reason) {
      attempts.push({ model: selectedModel, reason: reason instanceof Error ? reason.message.slice(0, 180) : "unknown_error" });
    }
  }

  return NextResponse.json({ code: "AI_UNAVAILABLE", message: "L’analyse IA est temporairement indisponible.", attempts }, { status: 502 });
}

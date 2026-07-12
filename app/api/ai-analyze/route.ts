import { NextRequest, NextResponse } from "next/server";

const MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "openai/gpt-oss-120b:free",
  "openai/gpt-oss-20b:free",
  "openrouter/free",
];

type Candidate = { word: string; count: number };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { concepts?: unknown; selectedWords?: unknown; summary?: unknown };
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED", message: "L’analyse IA n’est pas configurée." }, { status: 503 });

  let body: { transcript?: unknown; candidates?: unknown; language?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST", message: "Requête IA invalide." }, { status: 400 }); }

  const transcript = typeof body.transcript === "string" ? body.transcript.slice(0, 450_000) : "";
  const candidates = Array.isArray(body.candidates)
    ? body.candidates.filter((item): item is Candidate => Boolean(item && typeof item.word === "string" && typeof item.count === "number")).slice(0, 180)
    : [];
  if (!transcript || candidates.length < 10) return NextResponse.json({ code: "INVALID_REQUEST", message: "Transcription insuffisante." }, { status: 400 });

  const candidateList = candidates.map(({ word, count }) => `${word}:${count}`).join(", ");
  const minimumWordCount = Math.min(20, candidates.length);
  const requestedWordCount = Math.min(30, candidates.length);
  const prompt = `Tu analyses la transcription d'une vidéo en ${String(body.language || "français ou anglais")}.
Retourne uniquement un objet JSON avec:
- "concepts": entre ${minimumWordCount} et ${requestedWordCount} objets {"word": string, "relevance": number}. "word" doit être EXACTEMENT recopié depuis la liste candidate, y compris les expressions de plusieurs mots. "relevance" va de 0 à 100 et mesure l'importance du concept pour comprendre la vidéo. Privilégie les sujets, noms, objets, lieux, œuvres et idées spécifiques. Écarte strictement les tics de langage, verbes génériques et termes vagues. Ne change jamais l'orthographe et n'invente rien.
- "summary": 4 à 6 phrases autonomes, factuelles, dans la langue principale de la transcription, couvrant les idées essentielles sans répétition.

Mots candidats avec occurrences:
${candidateList}

Transcription:
${transcript}`;

  const attempts: Array<{ model: string; status?: number; reason: string }> = [];
  for (const model of MODELS) {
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
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.15,
          max_tokens: 1800,
        }),
      });
      if (!response.ok) {
        const failure = await response.text();
        attempts.push({ model, status: response.status, reason: failure.slice(0, 180) });
        continue;
      }
      const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = result.choices?.[0]?.message?.content;
      if (!content) { attempts.push({ model, reason: "empty_content" }); continue; }
      const parsed = parseJson(content);
      const allowed = new Set(candidates.map((item) => item.word));
      const rawConcepts: unknown[] = Array.isArray(parsed.concepts)
        ? parsed.concepts
        : Array.isArray(parsed.selectedWords) ? parsed.selectedWords.map((word, index) => ({ word, relevance: 100 - index })) : [];
      const seen = new Set<string>();
      const concepts = rawConcepts.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const word = "word" in item && typeof item.word === "string" ? item.word : "";
        if (!allowed.has(word) || seen.has(word)) return [];
        seen.add(word);
        const value = "relevance" in item && typeof item.relevance === "number" ? item.relevance : 50;
        return [{ word, relevance: Math.max(0, Math.min(100, Math.round(value))) }];
      }).sort((a, b) => b.relevance - a.relevance).slice(0, 30);
      const summary = Array.isArray(parsed.summary)
        ? parsed.summary.filter((sentence): sentence is string => typeof sentence === "string" && sentence.trim().length > 20).slice(0, 6)
        : [];
      if (concepts.length >= minimumWordCount) return NextResponse.json({ concepts, summary, model });
      attempts.push({ model, reason: `invalid_result:${concepts.length}_concepts:${summary.length}_sentences` });
    } catch (reason) {
      attempts.push({ model, reason: reason instanceof Error ? reason.message.slice(0, 180) : "unknown_error" });
    }
  }

  return NextResponse.json({ code: "AI_UNAVAILABLE", message: "L’analyse IA est temporairement indisponible.", attempts }, { status: 502 });
}

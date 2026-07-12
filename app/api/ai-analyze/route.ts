import { NextRequest, NextResponse } from "next/server";

const MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "qwen/qwen3-32b:free",
];

type Candidate = { word: string; count: number };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { selectedWords?: unknown; summary?: unknown };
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
  const prompt = `Tu analyses la transcription d'une vidéo en ${String(body.language || "français ou anglais")}.
Retourne uniquement un objet JSON avec:
- "selectedWords": 60 à 80 mots EXACTEMENT recopiés depuis la liste candidate, représentatifs des sujets, noms, objets, lieux, œuvres et idées de la vidéo. Écarte les tics de langage et termes génériques. Ne change jamais l'orthographe et n'invente aucun mot.
- "summary": 4 à 6 phrases autonomes, factuelles, dans la langue principale de la transcription, couvrant les idées essentielles sans répétition.

Mots candidats avec occurrences:
${candidateList}

Transcription:
${transcript}`;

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
          response_format: { type: "json_object" },
        }),
      });
      if (!response.ok) continue;
      const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = result.choices?.[0]?.message?.content;
      if (!content) continue;
      const parsed = parseJson(content);
      const allowed = new Set(candidates.map((item) => item.word));
      const selectedWords = Array.isArray(parsed.selectedWords)
        ? [...new Set(parsed.selectedWords.filter((word): word is string => typeof word === "string" && allowed.has(word)))].slice(0, 80)
        : [];
      const summary = Array.isArray(parsed.summary)
        ? parsed.summary.filter((sentence): sentence is string => typeof sentence === "string" && sentence.trim().length > 20).slice(0, 6)
        : [];
      if (selectedWords.length >= 20 && summary.length >= 3) return NextResponse.json({ selectedWords, summary, model });
    } catch { /* Try the next free model. */ }
  }

  return NextResponse.json({ code: "AI_UNAVAILABLE", message: "L’analyse IA est temporairement indisponible." }, { status: 502 });
}

import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const MODEL = "gpt-5.6-terra";
type Segment = { text: string; start: number; duration?: number };
type Claim = { claim: string; timestamp: number; evidence: string };

function formatTime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}` : `${minutes}:${String(rest).padStart(2, "0")}`;
}

function sampleSegments(segments: Segment[], maxLength = 150_000) {
  const lines = segments.map((segment) => `[${formatTime(segment.start)} | ${Math.floor(segment.start)}s] ${segment.text.trim()}`).filter((line) => line.length > 12);
  const joined = lines.join("\n");
  if (joined.length <= maxLength) return joined;
  const windows = 14;
  const windowLength = Math.floor(maxLength / windows);
  return Array.from({ length: windows }, (_, index) => {
    const start = Math.floor(index * (joined.length - windowLength) / (windows - 1));
    return joined.slice(start, start + windowLength);
  }).join("\n[… passage échantillonné …]\n");
}

function parseJson(content: string) {
  return JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  let body: { segments?: unknown; language?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 }); }

  if (!hasValidProPassword(body.password)) return NextResponse.json({ code: "PRO_UNAUTHORIZED" }, { status: 401 });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED" }, { status: 503 });

  const segments = Array.isArray(body.segments)
    ? body.segments.flatMap((item): Segment[] => {
      if (!item || typeof item !== "object") return [];
      const record = item as Record<string, unknown>;
      if (typeof record.text !== "string" || typeof record.start !== "number" || !Number.isFinite(record.start)) return [];
      return [{ text: record.text, start: Math.max(0, record.start), duration: typeof record.duration === "number" ? record.duration : undefined }];
    })
    : [];
  if (segments.length < 5) return NextResponse.json({ code: "INVALID_REQUEST" }, { status: 400 });

  const allowedTimestamps = segments.map((segment) => Math.floor(segment.start));
  const prompt = `Tu crées une carte de preuves pour une vidéo à partir de sa transcription horodatée, dans sa langue principale (${String(body.language || "français ou anglais")}).

Retourne uniquement un objet JSON de cette forme:
{"title":"titre court","overview":"synthèse de 2 phrases","claims":[{"claim":"affirmation centrale","timestamp":123,"evidence":"court extrait ou paraphrase fidèle du passage"}],"questions":["question utile"]}

Contraintes:
- Fournis 4 à 6 affirmations importantes, distinctes et vérifiables dans la transcription.
- Chaque timestamp est le nombre entier en secondes affiché après le séparateur | sur une ligne source. N'invente jamais un timestamp.
- L'evidence explique exactement ce que le passage source soutient, sans connaissance externe.
- Si une affirmation du locuteur est spéculative ou contestable, signale-le dans le texte de l'affirmation.
- Fournis 2 à 4 questions que la vidéo laisse ouvertes ou qui aideraient à la vérifier.
- N'ajoute aucun fait absent de la transcription.

Transcription horodatée:
${sampleSegments(segments)}`;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
        reasoning_effort: "medium",
        response_format: { type: "json_object" },
        max_completion_tokens: 5000,
      }),
    });
    if (!response.ok) return NextResponse.json({ code: "AI_UNAVAILABLE", detail: (await response.text()).slice(0, 240) }, { status: 502 });
    const result = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = parseJson(result.choices?.[0]?.message?.content ?? "");
    const claims = Array.isArray(parsed.claims) ? parsed.claims.flatMap((item): Claim[] => {
      if (!item || typeof item !== "object") return [];
      const record = item as Record<string, unknown>;
      if (typeof record.claim !== "string" || typeof record.evidence !== "string" || typeof record.timestamp !== "number") return [];
      const timestamp = Math.floor(record.timestamp);
      const nearest = allowedTimestamps.reduce((best, candidate) => Math.abs(candidate - timestamp) < Math.abs(best - timestamp) ? candidate : best, allowedTimestamps[0]);
      if (Math.abs(nearest - timestamp) > 3) return [];
      return [{ claim: record.claim.trim(), evidence: record.evidence.trim(), timestamp: nearest }];
    }).filter((claim) => claim.claim.length > 12 && claim.evidence.length > 12).slice(0, 6) : [];
    const questions = Array.isArray(parsed.questions) ? parsed.questions.filter((item): item is string => typeof item === "string" && item.trim().length > 10).map((item) => item.trim()).slice(0, 4) : [];
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "Carte de preuves";
    const overview = typeof parsed.overview === "string" ? parsed.overview.trim() : "";
    if (claims.length < 4 || !overview) return NextResponse.json({ code: "INVALID_RESULT" }, { status: 502 });
    return NextResponse.json({ title, overview, claims, questions, model: MODEL });
  } catch (error) {
    return NextResponse.json({ code: "AI_UNAVAILABLE", detail: error instanceof Error ? error.message : "unknown_error" }, { status: 502 });
  }
}

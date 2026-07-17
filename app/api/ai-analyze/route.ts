import { NextRequest, NextResponse } from "next/server";
import { hasValidProPassword } from "../../lib/pro-access";

const STANDARD_MODEL = "google/gemma-4-26b-a4b-it:free";
const PRO_MODEL = "gpt-5.6-luna";

type Candidate = { word: string; count: number };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as { axes?: unknown; concepts?: unknown; selectedWords?: unknown; summary?: unknown };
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
  let body: { transcript?: unknown; candidates?: unknown; language?: unknown; tier?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ code: "INVALID_REQUEST", message: "Requête IA invalide." }, { status: 400 }); }

  const isPro = body.tier === "pro";
  if (isPro && !hasValidProPassword(body.password)) {
    return NextResponse.json({ code: "PRO_UNAUTHORIZED", message: "Accès Pro non autorisé." }, { status: 401 });
  }
  const model = isPro ? PRO_MODEL : STANDARD_MODEL;
  const apiKey = isPro ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ code: "AI_NOT_CONFIGURED", message: "L’analyse IA n’est pas configurée." }, { status: 503 });

  const transcript = typeof body.transcript === "string" ? sampleTranscript(body.transcript) : "";
  const candidates = Array.isArray(body.candidates)
    ? body.candidates.filter((item): item is Candidate => Boolean(item && typeof item.word === "string" && typeof item.count === "number")).slice(0, 180)
    : [];
  if (!transcript || candidates.length < 10) return NextResponse.json({ code: "INVALID_REQUEST", message: "Transcription insuffisante." }, { status: 400 });

  const candidateList = candidates.map(({ word, count }, id) => `${id}|${word}|${count}`).join("\n");
  const minimumWordCount = Math.min(20, candidates.length);
  const requestedWordCount = Math.min(30, candidates.length);
  const proSelectionRules = isPro ? `
Règles éditoriales Pro obligatoires:
- Le nuage sert à comprendre précisément la vidéo et à naviguer vers des passages utiles, pas à produire une liste de thèmes génériques.
- Avant de choisir les concepts, identifie mentalement les 4 à 7 axes thématiques qui structurent réellement cette transcription. Déduis-les uniquement du contenu; n'utilise aucune liste de thèmes prédéfinis.
- Estime l'importance de chaque axe selon le temps qui lui est consacré, sa fréquence, sa place dans l'argumentation et son utilité pour comprendre la vidéo.
- Répartis les concepts entre ces axes proportionnellement à leur importance. Chaque axe majeur doit être représenté par au moins un concept, et idéalement deux. Aucun axe ne doit occuper plus de 35 % de la sélection, sauf si la vidéo ne traite véritablement que d'un seul sujet.
- Lorsque le contenu les distingue, couvre plusieurs fonctions narratives pertinentes parmi: sujet central, acteurs, causes, mécanismes, conséquences, exemples, controverses, décisions, solutions ou conclusions. Ces fonctions sont des repères généraux, pas des catégories obligatoires.
- Compose la sélection avec environ 65 % de concepts concrets et spécifiques (noms propres, organisations, objets, lieux, phénomènes, mécanismes ou expressions distinctives) et jusqu'à 35 % d'enjeux généraux indispensables à la couverture complète.
- Privilégie une expression de 2 à 4 mots lorsqu'elle est plus informative que son mot isolé, mais refuse les fragments de phrase, répétitions internes et associations grammaticalement incohérentes.
- Pénalise fortement les mots abstraits ou génériques isolés tels que world, future, problem, power, humans, people, things, time, need, work, good, bad, big, new et leurs équivalents français. Ne les conserve que s'ils sont indispensables au propos et qu'aucun candidat plus précis ne les remplace.
- Évite les doublons sémantiques et les concepts emboîtés: si une expression précise est retenue, ne retiens pas séparément son mot générique, sauf si les deux désignent clairement des idées différentes dans la transcription.
- La fréquence seule ne suffit pas. Un concept rare mais distinctif de cette vidéo doit devancer un mot fréquent et interchangeable avec n'importe quelle conversation.
- Avant de répondre, effectue deux contrôles: aucun axe majeur de la vidéo ne doit être absent, et les 10 concepts les mieux notés doivent permettre à une personne qui n'a pas vu la vidéo d'en reconnaître le sujet et les principales dimensions.
` : "";
  const outputContract = isPro
    ? `- "axes": de 4 à 7 objets {"name": string, "importance": number, "conceptIds": number[]}.
  - "name" décrit brièvement un axe réellement présent dans la transcription.
  - "importance" va de 1 à 100; la somme des importances doit être proche de 100.
  - "conceptIds" contient les identifiants candidats de cet axe, classés du plus important au moins important.
  - Retourne exactement ${requestedWordCount} identifiants uniques au total, avec au moins 2 identifiants par axe. Un identifiant ne peut appartenir qu'à un seul axe.`
    : `- "concepts": exactement ${requestedWordCount} objets {"id": number, "relevance": number}. "id" doit être un identifiant de la liste candidate. "relevance" va de 0 à 100 et mesure l'importance du concept pour comprendre la vidéo.`;
  const prompt = `Tu analyses la transcription d'une vidéo en ${String(body.language || "français ou anglais")}.
Retourne uniquement un objet JSON avec:
${outputContract}
Privilégie les sujets, noms, objets, lieux, œuvres et idées spécifiques. Écarte strictement les tics de langage, verbes génériques et termes vagues. N'invente aucun concept absent de la liste candidate.
${proSelectionRules}
Mots candidats au format id|libellé|occurrences:
${candidateList}

Transcription:
${transcript}`;

  const attempts: Array<{ model: string; status?: number; reason: string }> = [];
  for (const selectedModel of [model]) {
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
          model: selectedModel,
          messages: [{ role: "user", content: prompt }],
          ...(isPro
            ? { reasoning_effort: "low", response_format: { type: "json_object" }, max_completion_tokens: 3200 }
            : { temperature: 0.15, max_tokens: 1200, reasoning: { enabled: false } }),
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
      let validatedAxes: Array<{ name: string; importance: number; conceptIds: number[] }> = [];
      let rawConcepts: unknown[] = [];
      if (isPro && Array.isArray(parsed.axes)) {
        const usedIds = new Set<number>();
        validatedAxes = parsed.axes.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const name = "name" in item && typeof item.name === "string" ? item.name.trim() : "";
          const importance = "importance" in item && typeof item.importance === "number" ? Math.max(1, Math.min(100, item.importance)) : 0;
          const ids = "conceptIds" in item && Array.isArray(item.conceptIds)
            ? item.conceptIds.filter((id): id is number => typeof id === "number" && Number.isInteger(id) && id >= 0 && id < candidates.length && !usedIds.has(id))
            : [];
          if (!name || !importance || ids.length < 2) return [];
          ids.forEach((id) => usedIds.add(id));
          return [{ name, importance, conceptIds: ids }];
        }).slice(0, 7);
        const uniqueAxisNames = new Set(validatedAxes.map((axis) => axis.name.toLocaleLowerCase()));
        const totalIds = validatedAxes.reduce((sum, axis) => sum + axis.conceptIds.length, 0);
        const totalImportance = validatedAxes.reduce((sum, axis) => sum + axis.importance, 0);
        const largestAxis = Math.max(0, ...validatedAxes.map((axis) => axis.conceptIds.length));
        const axesAreValid = validatedAxes.length >= 4 && uniqueAxisNames.size === validatedAxes.length && totalIds >= minimumWordCount && totalImportance >= 80 && totalImportance <= 120 && largestAxis <= Math.ceil(totalIds * 0.4);
        if (axesAreValid) {
          rawConcepts = validatedAxes.flatMap((axis) => axis.conceptIds.map((id, index) => ({
            id,
            relevance: Math.round(axis.importance * 0.72 + 28 * (1 - index / Math.max(1, axis.conceptIds.length))),
          })));
        }
      } else {
        rawConcepts = Array.isArray(parsed.concepts)
          ? parsed.concepts
          : Array.isArray(parsed.selectedWords) ? parsed.selectedWords.map((word, index) => ({ word, relevance: 100 - index })) : [];
      }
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
      if (concepts.length >= minimumWordCount) return NextResponse.json({ concepts, axes: isPro ? validatedAxes : undefined, summary: [], model: selectedModel, tier: isPro ? "pro" : "standard" });
      attempts.push({ model: selectedModel, reason: `invalid_result:${concepts.length}_concepts` });
    } catch (reason) {
      attempts.push({ model: selectedModel, reason: reason instanceof Error ? reason.message.slice(0, 180) : "unknown_error" });
    }
  }

  return NextResponse.json({ code: "AI_UNAVAILABLE", message: "L’analyse IA est temporairement indisponible.", attempts }, { status: 502 });
}

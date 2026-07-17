import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the Nuage application", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Nuage — Comprendre une vidéo en un regard<\/title>/i);
  assert.match(html, /Une longue vidéo/);
  assert.match(html, /Créer le nuage/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("ships the analysis route and accessible interaction labels", async () => {
  const [page, route, aiRoute, summaryRoute, evidenceRoute, bsMeterRoute, proRoute, proAccess, transcriptLib] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/ai-analyze/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/ai-summary/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/evidence-map/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/bs-meter/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/pro-access/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/pro-access.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/youtube-transcript.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /Intl\.Segmenter/);
  assert.match(page, /CONVERSATION_STOP/);
  assert.match(page, /CAPTION_CUES/);
  assert.match(page, /TOKEN_ARTIFACTS/);
  assert.match(page, /ISOLATED_GENERIC/);
  assert.match(page, /TECHNICAL_SHORTS/);
  assert.match(page, /unigramQuota/);
  assert.match(page, /phraseQuota/);
  assert.match(page, /completeConcepts/);
  assert.match(page, /new Set\(phraseWords\)\.size/);
  assert.match(page, /join\(""\)\.replace/);
  assert.match(page, /token === "intelligent"/);
  assert.match(page, /endsWith\("ies"\)/);
  assert.match(page, /selectedTokenSets/);
  assert.match(page, /for \(const length of \[2, 3, 4\]\)/);
  assert.match(page, /segmentIndex > 1/);
  assert.match(page, /dedupeConcepts/);
  assert.match(page, /payload\.code === "VIDEO_UNAVAILABLE"/);
  assert.match(page, /aria-label=\{`\$\{item\.word\}/);
  assert.match(page, /loadVideoById/);
  assert.match(page, /transcriptQuote/);
  assert.match(page, /timestamp-quote/);
  assert.match(page, /timestamp-quote-slot/);
  assert.match(page, /timestamp-list/);
  assert.match(route, /INVALID_URL/);
  assert.match(route, /NO_TRANSCRIPT/);
  assert.match(route, /VIDEO_UNAVAILABLE/);
  assert.match(route, /FETCH_FAILED/);
  assert.match(route, /videoIdFromUrl/);
  assert.match(aiRoute, /OPENROUTER_API_KEY/);
  assert.match(aiRoute, /google\/gemma-4-26b-a4b-it:free/);
  assert.match(aiRoute, /gpt-5\.6-luna/);
  assert.match(aiRoute, /OPENAI_API_KEY/);
  assert.match(aiRoute, /api\.openai\.com\/v1\/chat\/completions/);
  assert.match(aiRoute, /max_completion_tokens: 3200/);
  assert.match(aiRoute, /reasoning: \{ enabled: true \}/);
  assert.match(aiRoute, /hasValidProPassword/);
  assert.match(aiRoute, /sampleTranscript/);
  assert.doesNotMatch(aiRoute, /openrouter\/free/);
  assert.doesNotMatch(aiRoute, /gpt-oss-20b:free/);
  assert.match(aiRoute, /"concepts"/);
  assert.match(aiRoute, /relevance/);
  assert.match(aiRoute, /minimumWordCount/);
  assert.match(aiRoute, /id\|libellé\|occurrences/);
  assert.match(aiRoute, /4 à 7 axes thématiques/);
  assert.match(aiRoute, /Aucun axe ne doit occuper plus de 35 %/);
  assert.match(aiRoute, /aucun axe majeur de la vidéo ne doit être absent/);
  assert.match(aiRoute, /"conceptIds"/);
  assert.match(aiRoute, /validatedAxes/);
  assert.match(aiRoute, /axesAreValid/);
  assert.match(aiRoute, /largestAxis/);
  assert.match(aiRoute, /65 % de concepts concrets et spécifiques/);
  assert.match(aiRoute, /Pénalise fortement les mots abstraits ou génériques isolés/);
  assert.match(aiRoute, /La fréquence seule ne suffit pas/);
  assert.match(aiRoute, /AI_UNAVAILABLE/);
  assert.match(summaryRoute, /OPENROUTER_API_KEY/);
  assert.match(summaryRoute, /gemma-4-26b-a4b-it:free/);
  assert.match(summaryRoute, /gpt-5\.6-luna/);
  assert.match(summaryRoute, /OPENAI_API_KEY/);
  assert.match(summaryRoute, /max_completion_tokens: 2400/);
  assert.match(summaryRoute, /reasoning: \{ enabled: true \}/);
  assert.match(summaryRoute, /hasValidProPassword/);
  assert.match(summaryRoute, /record\.sentence/);
  assert.match(page, /RÉSUMÉ IA/);
  assert.match(page, /navigator\.language/);
  assert.match(page, /language-switch/);
  assert.doesNotMatch(page, /Promise\.all/);
  assert.ok(page.indexOf('fetch("/api/ai-analyze"') < page.indexOf('fetch("/api/bs-meter"'));
  assert.ok(page.indexOf('fetch("/api/bs-meter"') < page.indexOf('fetch("/api/ai-summary"'));
  assert.match(page, /summaryReady &&/);
  assert.match(page, /Nuage Pro/);
  assert.match(page, /CARTE DE PREUVES/);
  assert.match(page, /\/api\/evidence-map/);
  assert.match(page, /evidenceMap\.claims/);
  assert.match(page, /\/api\/bs-meter/);
  assert.match(page, /BS METER/);
  assert.match(page, /bsMeter\.bsCount/);
  assert.match(page, /conceptExcerpts/);
  assert.match(page, /bsMeter\.bsWords\.map/);
  assert.match(page, /attempt < 2/);
  assert.match(page, /setBsRetrying\(true\)/);
  assert.match(page, /Nouvelle tentative…/);
  assert.match(bsMeterRoute, /Math\.round\(\(bsCount \/ total\) \* 100\)/);
  assert.match(bsMeterRoute, /reasoning: \{ enabled: true \}/);
  assert.match(bsMeterRoute, /gpt-5\.6-luna/);
  assert.match(bsMeterRoute, /assessments\.size !== concepts\.length/);
  assert.match(bsMeterRoute, /const BS_THRESHOLD = 40/);
  assert.match(bsMeterRoute, /bsScore/);
  assert.match(bsMeterRoute, /concept\.excerpts/);
  assert.match(evidenceRoute, /gpt-5\.6-terra/);
  assert.doesNotMatch(evidenceRoute, /gpt-5\.6-luna/);
  assert.match(evidenceRoute, /OPENAI_API_KEY/);
  assert.match(evidenceRoute, /allowedTimestamps/);
  assert.match(evidenceRoute, /Math\.abs\(nearest - timestamp\) > 3/);
  assert.match(evidenceRoute, /N'invente jamais un timestamp/);
  assert.match(evidenceRoute, /max_completion_tokens: 5000/);
  assert.match(page, /autoComplete="username" hidden/);
  assert.match(page, /\/api\/pro-access/);
  assert.doesNotMatch(page, /zatoichi/);
  assert.match(proRoute, /INVALID_PASSWORD/);
  assert.match(proAccess, /PRO_ACCESS_PASSWORD/);
  assert.match(transcriptLib, /YOUTUBE_INNERTUBE_API_KEY/);
  assert.doesNotMatch(transcriptLib, /AIza[0-9A-Za-z_-]{20,}/);
});

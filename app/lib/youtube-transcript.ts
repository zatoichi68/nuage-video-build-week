import {
  fetchTranscript,
  listLanguages,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptVideoUnavailableError,
  type TranscriptConfig,
} from "youtube-transcript-plus";

export class VideoUnavailableError extends Error {}
export class TranscriptUnavailableError extends Error {}

// YouTube exposes this browser key publicly in every watch page. Supplying the
// small bootstrap response avoids a preliminary page request that is commonly
// rejected from serverless data-centre networks; the library still uses the
// public Innertube player API and signed caption URLs for the actual data.
const INNERTUBE_BOOTSTRAP =
  '{"INNERTUBE_API_KEY":"REMOVED_GOOGLE_API_KEY"}';

function createTranscriptConfig(): TranscriptConfig {
  let playerSnapshot: Promise<{ body: string; status: number }> | null = null;
  return {
    retries: 2,
    retryDelay: 350,
    videoFetch: async () => new Response(INNERTUBE_BOOTSTRAP, {
      status: 200,
      headers: { "content-type": "text/html" },
    }),
    playerFetch: async ({ url, method, body, headers, signal }) => {
      playerSnapshot ??= (async () => {
        const androidResponse = await fetch(url, { method, body, headers, signal });
        const androidBody = await androidResponse.text();
        try {
          const androidJson = JSON.parse(androidBody);
          const tracks = androidJson.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (androidResponse.ok && Array.isArray(tracks) && tracks.length > 0) {
            return { body: androidBody, status: androidResponse.status };
          }

          const iosRequest = JSON.parse(body ?? "{}");
          iosRequest.context = iosRequest.context ?? {};
          iosRequest.context.client = {
            clientName: "IOS",
            clientVersion: "20.10.4",
            deviceMake: "Apple",
            deviceModel: "iPhone16,2",
            osName: "iPhone",
            osVersion: "18.3.1.22D72",
            hl: "en",
          };
          const iosResponse = await fetch(url, {
            method: "POST",
            body: JSON.stringify(iosRequest),
            headers,
            signal,
          });
          return { body: await iosResponse.text(), status: iosResponse.status };
        } catch {
          return { body: androidBody, status: androidResponse.status };
        }
      })();
      const snapshot = await playerSnapshot;
      return new Response(snapshot.body, {
        status: snapshot.status,
        headers: { "content-type": "application/json" },
      });
    },
    transcriptFetch: async ({ url, userAgent, signal }) => {
      const source = new URL(url);
      const hosts = [source.hostname, "www.youtube-nocookie.com", "video.google.com"];
      for (const hostname of [...new Set(hosts)]) {
        const candidate = new URL(source);
        candidate.hostname = hostname;
        const response = await fetch(candidate, {
          signal,
          headers: {
            "accept": "text/xml,application/xml;q=0.9,*/*;q=0.8",
            "accept-language": "fr-FR,fr;q=0.9,en;q=0.8",
            "referer": "https://www.youtube.com/",
            "user-agent": userAgent ?? "Mozilla/5.0",
          },
        });
        const body = await response.text();
        if (response.ok && body.includes("<text ")) {
          return new Response(body, {
            status: 200,
            headers: { "content-type": "text/xml; charset=utf-8" },
          });
        }
      }
      return new Response("", { status: 404 });
    },
  };
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));
}

export function videoIdFromUrl(input: string): string | null {
  try {
    const url = new URL(input.trim());
    const host = url.hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] ?? null;
    else if (["youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else if (/^\/(shorts|embed|live)\//.test(url.pathname)) id = url.pathname.split("/")[2] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function getPublicTranscript(videoId: string) {
  try {
    const transcriptConfig = createTranscriptConfig();
    const languages = await listLanguages(videoId, transcriptConfig);
    const preferred = languages.find((item) => item.languageCode.toLowerCase().startsWith("fr"))
      ?? languages.find((item) => item.languageCode.toLowerCase().startsWith("en"))
      ?? languages[0];
    if (!preferred) throw new TranscriptUnavailableError();

    const result = await fetchTranscript(videoId, {
      lang: preferred.languageCode,
      videoDetails: true,
      ...transcriptConfig,
    });
    return {
      videoId,
      title: result.videoDetails.title || "Vidéo YouTube",
      author: result.videoDetails.author || undefined,
      duration: result.videoDetails.lengthSeconds || undefined,
      language: preferred.languageCode,
      isAutoGenerated: preferred.isAutoGenerated,
      segments: result.segments.map((segment) => ({
        text: decodeEntities(segment.text).replace(/\n+/g, " ").trim(),
        start: segment.offset,
        duration: segment.duration,
      })),
    };
  } catch (reason) {
    if (reason instanceof YoutubeTranscriptVideoUnavailableError) throw new VideoUnavailableError();
    if (reason instanceof YoutubeTranscriptDisabledError || reason instanceof YoutubeTranscriptNotAvailableError || reason instanceof YoutubeTranscriptNotAvailableLanguageError) {
      throw new TranscriptUnavailableError();
    }
    throw reason;
  }
}

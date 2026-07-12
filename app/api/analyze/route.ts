import { NextRequest, NextResponse } from "next/server";
import {
  TranscriptUnavailableError,
  VideoUnavailableError,
  getPublicTranscript,
  videoIdFromUrl,
} from "@/app/lib/youtube-transcript";

function error(code: string, message: string, status: number) {
  return NextResponse.json({ code, message }, { status });
}

export async function POST(request: NextRequest) {
  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("INVALID_URL", "Collez une URL YouTube valide.", 400);
  }

  const videoId = typeof body.url === "string" ? videoIdFromUrl(body.url) : null;
  if (!videoId) return error("INVALID_URL", "Cette URL YouTube n’est pas reconnue.", 400);

  try {
    return NextResponse.json(await getPublicTranscript(videoId));
  } catch (reason) {
    if (reason instanceof VideoUnavailableError) {
      return error("VIDEO_UNAVAILABLE", "Cette vidéo est privée, restreinte ou indisponible.", 404);
    }
    if (reason instanceof TranscriptUnavailableError) {
      return error("NO_TRANSCRIPT", "Cette vidéo ne possède pas de sous-titres publics accessibles.", 422);
    }
    return error("FETCH_FAILED", "Impossible de récupérer la transcription pour le moment. Réessayez dans quelques instants.", 502);
  }
}

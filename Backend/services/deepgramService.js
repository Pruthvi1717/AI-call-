import fetch from "node-fetch";
import dotenv from "dotenv";
import FormData from "form-data";

dotenv.config();

function resolveDeepgramContentType(mimeType = "") {
  const normalized = String(mimeType).toLowerCase();
  if (normalized.includes("webm")) return "audio/webm";
  if (normalized.includes("ogg")) return "audio/ogg";
  if (normalized.includes("mp4")) return "audio/mp4";
  if (normalized.includes("mpeg") || normalized.includes("mp3")) return "audio/mpeg";
  return "audio/wav";
}

function extensionFromMime(mimeType = "") {
  const normalized = String(mimeType).toLowerCase();
  if (normalized.includes("ogg")) return "ogg";
  if (normalized.includes("mp4")) return "mp4";
  if (normalized.includes("mpeg") || normalized.includes("mp3")) return "mp3";
  if (normalized.includes("wav")) return "wav";
  return "webm";
}

async function transcribeWithGroq(audioBuffer, mimeType) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("Groq STT fallback unavailable: missing GROQ_API_KEY");
  }

  const form = new FormData();
  const ext = extensionFromMime(mimeType);
  form.append("file", audioBuffer, {
    filename: `recording.${ext}`,
    contentType: resolveDeepgramContentType(mimeType),
  });
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "json");
  form.append("temperature", "0");

  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      ...form.getHeaders(),
    },
    body: form,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Groq STT error: ${JSON.stringify(data)}`);
  }

  const text = (data?.text || "").trim();
  if (!text) {
    throw new Error("Groq STT returned empty transcript");
  }
  return text;
}

export async function transcribeAudio(audioBuffer, mimeType) {
  try {
    if (!process.env.DEEPGRAM_API_KEY) {
      throw new Error("Missing DEEPGRAM_API_KEY in backend .env");
    }

    const primaryContentType = resolveDeepgramContentType(mimeType);
    const tryOrder = [
      primaryContentType,
      "audio/webm",
      "audio/ogg",
      "audio/mp4",
      "audio/wav",
    ].filter((type, idx, arr) => arr.indexOf(type) === idx);

    let data = null;
    let lastError = "";
    let contentTypeUsed = primaryContentType;

    for (const contentType of tryOrder) {
      const response = await fetch(
        "https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true&utterances=true",
        {
          method: "POST",
          headers: {
            Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`,
            "Content-Type": contentType,
          },
          body: audioBuffer,
        }
      );

      const candidate = await response.json();
      if (response.ok) {
        data = candidate;
        contentTypeUsed = contentType;
        break;
      }

      const errMsg = candidate?.err_msg || "";
      lastError = JSON.stringify(candidate);
      const unsupported = /unsupported|failed to process audio|corrupt/i.test(errMsg);
      if (!unsupported) {
        throw new Error(`Deepgram error: ${lastError}`);
      }
    }

    if (!data) {
      throw new Error(`Deepgram error: ${lastError}`);
    }

    const utterances = data?.results?.utterances;
    const channelTranscript =
      data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";

    let fullTranscript = "";
    if (typeof channelTranscript === "string" && channelTranscript.trim()) {
      fullTranscript = channelTranscript.trim();
    } else if (Array.isArray(utterances) && utterances.length > 0) {
      fullTranscript = utterances
        .map((u) => (u?.transcript || "").trim())
        .filter(Boolean)
        .join(" ");
    }

    if (!fullTranscript) {
      return await transcribeWithGroq(audioBuffer, mimeType);
    }

    return fullTranscript;

  } catch (err) {
    try {
      const fallback = await transcribeWithGroq(audioBuffer, mimeType);
      return fallback;
    } catch (fallbackErr) {
      console.error("Deepgram service error:", err.message);
      console.error("Groq STT fallback error:", fallbackErr.message);
      throw err;
    }
  }
}
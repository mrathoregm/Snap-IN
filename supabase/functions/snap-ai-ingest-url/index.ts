import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BYTES = 2_000_000;
const MAX_TEXT_CHARS = 250_000;
const CHUNK_SIZE = 1_400;
const CHUNK_OVERLAP = 180;

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validatePublicHttpsUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Please provide a valid website URL.");
  }

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS website links are allowed.");
  }
  if (url.username || url.password) {
    throw new Error("URLs containing login credentials are not allowed.");
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const blockedHost =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    host === "metadata.google";

  const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
  const isIpv6 = host.includes(":");
  if (blockedHost || isIpv4 || isIpv6 || !host.includes(".")) {
    throw new Error("This address is not accepted as a public website.");
  }

  url.hash = "";
  return url;
}

async function readLimitedText(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_BYTES) throw new Error("This webpage is too large to import (2 MB limit).");

  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let output = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error("This webpage is too large to import (2 MB limit).");
      }
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return output;
}

async function fetchPublicPage(startUrl: URL) {
  let current = startUrl;

  for (let hop = 0; hop <= 3; hop++) {
    current = validatePublicHttpsUrl(current.toString());
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    let response: Response;
    try {
      response = await fetch(current.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "SnapAI-KnowledgeBot/1.0 (+https://github.com/mrathoregm/Snap-IN)",
          "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("The website took too long to respond.");
      }
      throw new Error("Could not connect to this website.");
    } finally {
      clearTimeout(timeout);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || hop === 3) throw new Error("Too many or invalid website redirects.");
      current = new URL(location, current);
      continue;
    }

    if (!response.ok) throw new Error("Website returned HTTP " + response.status + ".");
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml") &&
      !contentType.includes("text/plain")
    ) {
      throw new Error("This link does not point to a readable webpage.");
    }

    const raw = await readLimitedText(response);
    if (new TextEncoder().encode(raw).byteLength > MAX_BYTES) {
      throw new Error("This webpage is too large to import (2 MB limit).");
    }
    return { raw, finalUrl: current, status: response.status, contentType };
  }

  throw new Error("Could not safely follow the website URL.");
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–",
    mdash: "—", copy: "©", reg: "®", trade: "™",
  };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      try {
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : " ";
      } catch {
        return " ";
      }
    }
    return named[entity.toLowerCase()] ?? " ";
  });
}

function extractPage(raw: string, fallbackTitle: string) {
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeEntities((titleMatch?.[1] || fallbackTitle).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").trim().slice(0, 300) || fallbackTitle;

  let text = raw
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|canvas|iframe|nav|footer|header|aside|form|button)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/section|\/article|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  text = decodeEntities(text)
    .replace(/\r/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (text.length > MAX_TEXT_CHARS) text = text.slice(0, MAX_TEXT_CHARS);
  if (text.length < 200) {
    throw new Error("Not enough readable text was found on this page.");
  }
  return { title, text };
}

function makeChunks(text: string) {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length && chunks.length < 250) {
    let end = Math.min(start + CHUNK_SIZE, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(" ", end);
      if (boundary > start + Math.floor(CHUNK_SIZE * 0.65)) end = boundary;
    }
    const part = text.slice(start, end).trim();
    if (part.length >= 40) chunks.push(part);
    if (end >= text.length) break;
    start = Math.max(start + 1, end - CHUNK_OVERLAP);
  }

  if (!chunks.length) throw new Error("No usable text sections could be created.");
  return chunks;
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) {
      return respond({ error: "Please sign in to use Snap AI." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return respond({ error: "Snap AI server configuration is incomplete." }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return respond({ error: "Your session is invalid. Please sign in again." }, 401);
    }

    let body: { url?: unknown };
    try {
      body = await req.json();
    } catch {
      return respond({ error: "A JSON request body is required." }, 400);
    }
    if (typeof body.url !== "string" || body.url.length > 2048) {
      return respond({ error: "Please provide one website URL (maximum 2048 characters)." }, 400);
    }

    const requestedUrl = validatePublicHttpsUrl(body.url.trim());
    const page = await fetchPublicPage(requestedUrl);
    const extracted = extractPage(page.raw, page.finalUrl.hostname);
    const chunks = makeChunks(extracted.text);
    const contentHash = await sha256(extracted.text);
    const ownerId = authData.user.id;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const sourcePayload = {
      owner_id: ownerId,
      url: body.url.trim(),
      canonical_url: page.finalUrl.toString(),
      domain: page.finalUrl.hostname,
      title: extracted.title,
      status: "indexed",
      http_status: page.status,
      content_hash: contentHash,
      last_fetched_at: new Date().toISOString(),
      error_message: null,
      updated_at: new Date().toISOString(),
    };

    const { data: source, error: sourceError } = await admin
      .from("snap_ai_sources")
      .upsert(sourcePayload, { onConflict: "owner_id,canonical_url" })
      .select("id,canonical_url,title")
      .single();
    if (sourceError || !source) throw new Error("Could not save the source record.");

    const documentPayload = {
      owner_id: ownerId,
      source_id: source.id,
      title: extracted.title,
      source_url: page.finalUrl.toString(),
      content: extracted.text,
      language: "und",
      content_hash: contentHash,
      fetched_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: document, error: documentError } = await admin
      .from("snap_ai_documents")
      .upsert(documentPayload, { onConflict: "source_id" })
      .select("id")
      .single();
    if (documentError || !document) throw new Error("Could not save the webpage content.");

    const chunkRows = chunks.map((content, index) => ({
      owner_id: ownerId,
      document_id: document.id,
      chunk_index: index,
      content,
    }));

    const { error: chunkError } = await admin
      .from("snap_ai_chunks")
      .upsert(chunkRows, { onConflict: "document_id,chunk_index" });
    if (chunkError) throw new Error("Could not index the webpage sections.");

    const { error: cleanupError } = await admin
      .from("snap_ai_chunks")
      .delete()
      .eq("document_id", document.id)
      .gte("chunk_index", chunks.length);
    if (cleanupError) throw new Error("The webpage was saved, but old sections could not be cleaned up.");

    return respond({
      success: true,
      message: "Webpage saved to your Snap AI Knowledge Base.",
      source: { id: source.id, url: source.canonical_url, title: source.title },
      document_id: document.id,
      characters_saved: extracted.text.length,
      sections_indexed: chunks.length,
      content_hash: contentHash,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Snap AI could not import this webpage.";
    const status = /valid website|HTTPS|public website|credentials|URL/i.test(message) ? 400 : 422;
    return respond({ error: message }, status);
  }
});
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_QUERY = 1200;
const MAX_PAGE_CHARS = 20_000;
const CHUNK_SIZE = 1_400;
const CHUNK_OVERLAP = 180;

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isPublicHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return url.protocol === "https:" &&
      !url.username && !url.password &&
      !host.includes(":") &&
      !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) &&
      host.includes(".") &&
      host !== "localhost" &&
      !host.endsWith(".localhost") &&
      !host.endsWith(".local") &&
      !host.endsWith(".internal");
  } catch {
    return false;
  }
}

function makeChunks(text: string) {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length && chunks.length < 30) {
    let end = Math.min(start + CHUNK_SIZE, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(" ", end);
      if (boundary > start + 900) end = boundary;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk.length >= 40) chunks.push(chunk);
    if (end >= text.length) break;
    start = Math.max(start + 1, end - CHUNK_OVERLAP);
  }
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
    const tavilyKey = Deno.env.get("TAVILY_API_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return respond({ error: "Snap AI server configuration is incomplete." }, 500);
    }
    if (!tavilyKey) {
      return respond({
        error: "Web search is not connected yet. Add TAVILY_API_KEY to Supabase Edge Function secrets.",
        setup_required: true,
      }, 503);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return respond({ error: "Your session is invalid. Please sign in again." }, 401);
    }

    let body: { query?: unknown; max_results?: unknown };
    try {
      body = await req.json();
    } catch {
      return respond({ error: "A JSON request body is required." }, 400);
    }

    if (typeof body.query !== "string" || body.query.trim().length < 3 || body.query.length > MAX_QUERY) {
      return respond({ error: "Enter a search question between 3 and 1200 characters." }, 400);
    }
    const query = body.query.trim();
    const maxResults = Math.max(1, Math.min(Number(body.max_results) || 5, 5));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    let searchResponse: Response;
    try {
      searchResponse = await fetch("https://api.tavily.com/search", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Authorization": "Bearer " + tavilyKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          search_depth: "basic",
          topic: "general",
          max_results: maxResults,
          include_raw_content: true,
          include_answer: false,
        }),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return respond({ error: "Web search timed out. Please try again." }, 504);
      }
      return respond({ error: "Could not connect to the web search service." }, 502);
    } finally {
      clearTimeout(timeout);
    }

    const searchData = await searchResponse.json().catch(() => ({}));
    if (!searchResponse.ok) {
      const message = searchResponse.status === 429
        ? "Web search limit reached. Check your Tavily monthly credits and try again later."
        : searchResponse.status === 401
        ? "The Tavily API key was rejected. Check the TAVILY_API_KEY secret."
        : "Web search failed (HTTP " + searchResponse.status + ").";
      return respond({ error: message }, searchResponse.status === 429 ? 429 : 502);
    }

    const results = Array.isArray(searchData.results) ? searchData.results : [];
    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const ownerId = authData.user.id;
    const indexed: Array<{ title: string; url: string; sections: number }> = [];
    const skipped: Array<{ url: string; reason: string }> = [];

    for (const item of results) {
      const resultUrl = typeof item.url === "string" ? item.url : "";
      if (!isPublicHttpsUrl(resultUrl)) {
        skipped.push({ url: resultUrl.slice(0, 200), reason: "Unsafe or unsupported URL" });
        continue;
      }

      const canonical = new URL(resultUrl);
      canonical.hash = "";
      const pageText = typeof item.raw_content === "string" && item.raw_content.trim()
        ? item.raw_content
        : typeof item.content === "string" ? item.content : "";
      const content = pageText.replace(/\s+/g, " ").trim().slice(0, MAX_PAGE_CHARS);
      if (content.length < 120) {
        skipped.push({ url: canonical.toString(), reason: "Search provider returned too little page text" });
        continue;
      }

      const title = (typeof item.title === "string" && item.title.trim()
        ? item.title.trim()
        : canonical.hostname).slice(0, 300);
      const contentHash = await sha256(content);
      const chunks = makeChunks(content);
      if (!chunks.length) {
        skipped.push({ url: canonical.toString(), reason: "No searchable sections found" });
        continue;
      }

      const now = new Date().toISOString();
      const { data: source, error: sourceError } = await supabaseAdmin
        .from("snap_ai_sources")
        .upsert({
          owner_id: ownerId,
          url: resultUrl,
          canonical_url: canonical.toString(),
          domain: canonical.hostname,
          title,
          status: "indexed",
          http_status: null,
          content_hash: contentHash,
          last_fetched_at: now,
          error_message: null,
          updated_at: now,
        }, { onConflict: "owner_id,canonical_url" })
        .select("id")
        .single();

      if (sourceError || !source) {
        skipped.push({ url: canonical.toString(), reason: "Could not save source record" });
        continue;
      }

      const { data: document, error: documentError } = await supabaseAdmin
        .from("snap_ai_documents")
        .upsert({
          owner_id: ownerId,
          source_id: source.id,
          title,
          source_url: canonical.toString(),
          content,
          language: "und",
          content_hash: contentHash,
          fetched_at: now,
          updated_at: now,
        }, { onConflict: "source_id" })
        .select("id")
        .single();

      if (documentError || !document) {
        skipped.push({ url: canonical.toString(), reason: "Could not save extracted text" });
        continue;
      }

      const rows = chunks.map((chunk, index) => ({
        owner_id: ownerId,
        document_id: document.id,
        chunk_index: index,
        content: chunk,
      }));
      const { error: chunkError } = await supabaseAdmin
        .from("snap_ai_chunks")
        .upsert(rows, { onConflict: "document_id,chunk_index" });

      if (chunkError) {
        skipped.push({ url: canonical.toString(), reason: "Could not index text sections" });
        continue;
      }

      await supabaseAdmin
        .from("snap_ai_chunks")
        .delete()
        .eq("document_id", document.id)
        .gte("chunk_index", chunks.length);

      indexed.push({ title, url: canonical.toString(), sections: chunks.length });
    }

    return respond({
      success: true,
      query,
      found: results.length,
      indexed_count: indexed.length,
      indexed,
      skipped,
      message: indexed.length
        ? "Search results saved to your private Snap AI Knowledge Base."
        : "No usable pages were saved. Try a more specific search.",
    });
  } catch {
    return respond({ error: "Snap AI could not complete this web search." }, 500);
  }
});
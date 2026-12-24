import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const action = ["reset", "check_username"].includes(body.action) ? body.action : "login";
    if (!identifier || identifier.length > 254) return respond({ error: "Enter a valid username or email." }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseUrl || !serviceKey || !publishableKey) return respond({ error: "Authentication service is not configured." }, 500);

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (action === "check_username") {
      if (!/^[a-zA-Z0-9_.]{3,24}$/.test(identifier)) return respond({ available: false, error: "Username must be 3–24 characters: letters, numbers, dot or underscore." }, 400);
      const { data: existing, error: checkError } = await admin
        .from("profiles").select("id").eq("username", identifier).maybeSingle();
      if (checkError) return respond({ error: "Could not check username availability." }, 500);
      return respond({ available: !existing });
    }

    let email = identifier.includes("@") ? identifier.toLowerCase() : "";
    if (!email) {
      const { data: profile, error: profileError } = await admin
        .from("profiles").select("id").eq("username", identifier).maybeSingle();
      if (profileError || !profile) {
        if (action === "reset") return respond({ message: "If the account exists, a password reset link has been sent." });
        return respond({ error: "Invalid username/email or password." }, 401);
      }
      const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
      email = userData?.user?.email || "";
      if (userError || !email) {
        if (action === "reset") return respond({ message: "If the account exists, a password reset link has been sent." });
        return respond({ error: "Invalid username/email or password." }, 401);
      }
    }

    const publicClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    if (action === "reset") {
      await publicClient.auth.resetPasswordForEmail(email);
      return respond({ message: "If the account exists, a password reset link has been sent." });
    }

    if (!password) return respond({ error: "Password is required." }, 400);
    const { data, error } = await publicClient.auth.signInWithPassword({ email, password });
    if (error || !data.session) return respond({ error: "Invalid username/email or password." }, 401);
    return respond({ session: data.session, user: data.user });
  } catch (_error) {
    return respond({ error: "Unable to process the request. Please try again." }, 400);
  }
});
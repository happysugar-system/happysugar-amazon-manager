const scope = "advertising::campaign_management";
const amazonAuth = "https://apac.account.amazon.com/ap/oa";
const amazonToken = "https://api.amazon.co.jp/auth/o2/token";
const amazonProfiles = "https://advertising-api-fe.amazon.com/v2/profiles";
const gateway = "https://osldblrpjmcpmxmucqwo.supabase.co/functions/v1/amazon-ads-oauth";
const callback = gateway + "/callback";
const cookieName = "__Secure-amazon_ads_oauth";
const allowedOrigins = new Set(["https://happysugar-system.github.io", "http://127.0.0.1:8787"]);
const opaque = /^[A-Za-z0-9_-]{43}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const profileIdPattern = /^[0-9]{1,30}$/;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function nonce() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function headers(req) {
  const result = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Vary": "Origin",
  };
  const origin = req.headers.get("Origin");
  if (allowedOrigins.has(origin)) {
    result["Access-Control-Allow-Origin"] = origin;
    result["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    result["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
  }
  return result;
}

function sessionCookie(value, maxAge) {
  return cookieName + "=" + value + "; Path=/functions/v1/amazon-ads-oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=" + maxAge;
}

function json(req, value, status = 200) {
  return Response.json(value, { status, headers: headers(req) });
}

function browserMessage(req, message, status) {
  return new Response(message, {
    status,
    headers: { ...headers(req), "Content-Type": "text/plain; charset=utf-8",
      "Set-Cookie": sessionCookie("", 0) },
  });
}

function supabaseConfig(env) {
  const url = env.get("SUPABASE_URL");
  const key = env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new HttpError(503, "Supabase configuration is missing.");
  return { url, key };
}

function amazonConfig(env) {
  const id = env.get("AMAZON_ADS_CLIENT_ID");
  const secret = env.get("AMAZON_ADS_CLIENT_SECRET");
  if (!id || !secret) throw new HttpError(503, "Amazon Ads client credentials are missing.");
  return { id, secret };
}

function request(fetcher, url, init = {}) {
  return fetcher(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10000) });
}

async function database(ctx, path, { method = "GET", body, prefer } = {}) {
  const config = supabaseConfig(ctx.env);
  const response = await request(ctx.fetcher, config.url + "/rest/v1/" + path, {
    method,
    headers: { apikey: config.key, Authorization: "Bearer " + config.key,
      "Content-Type": "application/json", ...(prefer && { Prefer: prefer }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 409) throw new HttpError(409, "この広告プロファイルは別の店舗に紐づいています。");
  if (!response.ok) throw new HttpError(502, "Supabaseの処理に失敗しました。");
  return response.status === 204 || prefer === "return=minimal" ? null : response.json();
}

function query(table, params) {
  return table + "?" + new URLSearchParams(params);
}

async function admin(ctx, req) {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) throw new HttpError(401, "管理者としてログインしてください。");
  const config = supabaseConfig(ctx.env);
  const response = await request(ctx.fetcher, config.url + "/auth/v1/user", {
    headers: { apikey: config.key, Authorization: authorization },
  });
  if (response.status === 401 || response.status === 403) throw new HttpError(401, "管理者としてログインしてください。");
  if (!response.ok) throw new HttpError(502, "Supabaseの認証確認に失敗しました。");
  const { id } = await response.json();
  const rows = await database(ctx, query("staff_profiles", {
    select: "user_id", user_id: "eq." + id, active: "eq.true", role: "eq.admin",
  }));
  if (rows.length !== 1) throw new HttpError(403, "管理者権限が必要です。");
  return id;
}

async function smallBody(req) {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    size += value.length;
    if (size > 4096) {
      await reader.cancel();
      throw new HttpError(413, "入力が長すぎます。");
    }
    body += decoder.decode(value, { stream: true });
  }
}

async function input(req) {
  if (!req.headers.get("Content-Type")?.startsWith("application/json")) throw new HttpError(415, "JSONが必要です。");
  try {
    return JSON.parse(await smallBody(req)) ?? {};
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "入力を確認してください。");
  }
}

async function begin(ctx, req, user) {
  const { account } = await input(req);
  if (typeof account !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(account)) throw new HttpError(400, "店舗を選択してください。");
  amazonConfig(ctx.env);
  const stores = await database(ctx, query("amazon_accounts", { select: "code", code: "eq." + account }));
  if (stores.length !== 1) throw new HttpError(400, "店舗を選択してください。");
  await database(ctx, "rpc/amazon_ads_prune_flows", { method: "POST", body: {} });
  const launch = nonce();
  await database(ctx, "amazon_ads_oauth_flows", {
    method: "POST", prefer: "return=minimal",
    body: { account_code: account, admin_id: user, launch_hash: await hash(launch) },
  });
  return json(req, { launch });
}

async function launch(ctx, req) {
  if (!allowedOrigins.has(req.headers.get("Origin")) ||
      !req.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")) {
    throw new HttpError(403, "管理画面から認証を開始してください。");
  }
  const ticket = new URLSearchParams(await smallBody(req)).get("launch");
  if (!opaque.test(ticket ?? "")) throw new HttpError(400, "認証を開始し直してください。");
  const { id } = amazonConfig(ctx.env);
  const state = nonce();
  const browser = nonce();
  const verifier = nonce();
  const rows = await database(ctx, query("amazon_ads_oauth_flows", {
    select: "id", launch_hash: "eq." + await hash(ticket),
    browser_hash: "is.null", expires_at: "gt." + new Date().toISOString(),
  }), { method: "PATCH", prefer: "return=representation",
    body: { state_hash: await hash(state), browser_hash: await hash(browser), verifier } });
  if (rows.length !== 1) throw new HttpError(400, "認証を開始し直してください。");
  const location = new URL(amazonAuth);
  location.search = new URLSearchParams({ client_id: id, scope, response_type: "code",
    redirect_uri: callback, state, code_challenge: await hash(verifier), code_challenge_method: "S256" }).toString();
  return new Response(null, { status: 303,
    headers: { ...headers(req), Location: location.href, "Set-Cookie": sessionCookie(browser, 600) } });
}

async function exchange(ctx, authorizationCode, verifier) {
  const { id, secret } = amazonConfig(ctx.env);
  const response = await request(ctx.fetcher, amazonToken, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code: authorizationCode,
      client_id: id, client_secret: secret, redirect_uri: callback, code_verifier: verifier }),
  });
  if (!response.ok) throw new HttpError(502, "Amazonのトークン交換に失敗しました。返信URLと設定を確認して再試行してください。");
  const tokens = await response.json();
  if (typeof tokens.access_token !== "string" || !tokens.access_token ||
      typeof tokens.refresh_token !== "string" || !tokens.refresh_token) {
    throw new HttpError(502, "Amazonから必要なトークンを取得できませんでした。");
  }
  const result = await request(ctx.fetcher, amazonProfiles, {
    headers: { Authorization: "Bearer " + tokens.access_token, "Amazon-Advertising-API-ClientId": id },
  });
  if (!result.ok) throw new HttpError(502, "Amazon広告プロファイルを取得できませんでした。");
  const profiles = JSON.parse(await result.text(), (key, value, context) => {
    if (key !== "profileId" || typeof value !== "number") return value;
    return context?.source ?? (Number.isSafeInteger(value) ? String(value) : null);
  });
  if (!Array.isArray(profiles)) throw new HttpError(502, "Amazonのプロファイル応答を確認できませんでした。");
  const candidates = profiles.filter(p => p?.countryCode === "JP" && typeof p.profileId === "string" &&
    profileIdPattern.test(p.profileId)).map(p => ({
    id: p.profileId,
    name: String(p.accountInfo?.name ?? "").slice(0, 150),
    type: String(p.accountInfo?.type ?? "").slice(0, 30),
  }));
  if (!candidates.length) throw new HttpError(422, "このAmazonユーザーで利用できる日本の広告プロファイルがありません。");
  return { candidates, refreshToken: tokens.refresh_token };
}

async function receive(ctx, req, params) {
  const state = params.get("state");
  const browser = req.headers.get("Cookie")?.split(/;\s*/).find(c => c.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  if (params.getAll("state").length !== 1 || !opaque.test(state ?? "") || !opaque.test(browser ?? "")) {
    throw new HttpError(400, "認証セッションを確認できません。管理画面から開始し直してください。");
  }
  const selection = query("amazon_ads_oauth_flows", {
    select: "id,verifier", state_hash: "eq." + await hash(state), browser_hash: "eq." + await hash(browser),
    expires_at: "gt." + new Date().toISOString(),
  });
  const [flow] = await database(ctx, selection);
  if (!flow?.verifier) throw new HttpError(400, "認証セッションが無効か、すでに使われています。");
  // The conditional update claims the state before exchanging the one-use code.
  const claimed = await database(ctx, selection, { method: "PATCH", prefer: "return=representation",
    body: { state_hash: null, verifier: null } });
  if (claimed.length !== 1) throw new HttpError(400, "認証セッションはすでに使われています。");
  const code = params.get("code");
  if (params.has("error") || params.getAll("code").length !== 1 || !code || code.length > 2048) {
    return browserMessage(req, "認証が中止されました。管理画面から再試行できます。", 400);
  }
  const { candidates, refreshToken } = await exchange(ctx, code, flow.verifier);
  const staged = await database(ctx, "rpc/amazon_ads_stage_grant", { method: "POST",
    body: { p_flow: flow.id, p_candidates: candidates, p_token: refreshToken } });
  if (!staged) throw new HttpError(409, "認証セッションの有効期限または管理者権限を確認してください。");
  return browserMessage(req, "Amazonの認証が完了しました。このタブを閉じて、管理画面で候補を更新し、広告プロファイルを選択してください。", 200);
}

async function status(ctx, req, user) {
  const [stores, connections, pending] = await Promise.all([
    database(ctx, query("amazon_accounts", { select: "code,brand", order: "code" })),
    database(ctx, query("amazon_ads_connections", { select: "account_code,profile_id,connected_at" })),
    database(ctx, query("amazon_ads_oauth_flows", {
      select: "id,account_code,candidates", admin_id: "eq." + user, candidates: "not.is.null",
      expires_at: "gt." + new Date().toISOString(), order: "expires_at.desc",
    })),
  ]);
  return json(req, { stores, connections, pending });
}

async function confirm(ctx, req, user) {
  const { flow, profile } = await input(req);
  if (typeof flow !== "string" || typeof profile !== "string" || !uuid.test(flow) || !profileIdPattern.test(profile)) {
    throw new HttpError(400, "プロファイルを選択してください。");
  }
  const saved = await database(ctx, "rpc/amazon_ads_confirm_profile", { method: "POST",
    body: { p_flow: flow, p_admin: user, p_profile: profile } });
  if (!saved) throw new HttpError(409, "候補の有効期限が切れたか、すでに確定しています。");
  return json(req, { saved: true });
}

export function createHandler(env, fetcher = fetch) {
  const ctx = { env, fetcher };
  return async req => {
    const url = new URL(req.url);
    const route = url.pathname.split("/").at(-1);
    try {
      if (req.method === "OPTIONS" && allowedOrigins.has(req.headers.get("Origin"))) {
        return new Response(null, { status: 204, headers: headers(req) });
      }
      if (route === "callback" && req.method === "GET") return await receive(ctx, req, url.searchParams);
      if (route === "launch" && req.method === "POST") return await launch(ctx, req);
      if (route === "status" && req.method === "GET") return await status(ctx, req, await admin(ctx, req));
      if (route === "start" && req.method === "POST") return await begin(ctx, req, await admin(ctx, req));
      if (route === "confirm" && req.method === "POST") return await confirm(ctx, req, await admin(ctx, req));
      return json(req, { error: "Not found" }, 404);
    } catch (error) {
      const statusCode = error instanceof HttpError ? error.status : 502;
      const message = error instanceof HttpError ? error.message : "認証処理に失敗しました。再試行してください。";
      return route === "callback" ? new Response(message, {
        status: statusCode, headers: { ...headers(req), "Content-Type": "text/plain; charset=utf-8" },
      }) : json(req, { error: message }, statusCode);
    }
  };
}

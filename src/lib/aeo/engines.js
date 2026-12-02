// One function per AI tool. Each takes a prompt and returns { model, text, sources: [{ url, title }] }.
// Plain fetch, no SDKs: this package has no dependencies. Web search is on for all three,
// because that is how the consumer products answer "which app should I use" questions.

async function post(url, headers, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  const raw = await res.text();
  if (!res.ok) {
    const err = new Error(`${new URL(url).hostname} answered ${res.status}: ${raw.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(raw);
}

async function chatgpt(prompt, env) {
  const model = env.AEO_OPENAI_MODEL || "gpt-5";
  const data = await post(
    "https://api.openai.com/v1/responses",
    { authorization: `Bearer ${env.OPENAI_API_KEY}` },
    { model, tools: [{ type: "web_search" }], input: prompt },
  );
  let text = "";
  const sources = [];
  for (const item of data.output || []) {
    if (item.type !== "message") continue;
    for (const part of item.content || []) {
      if (part.type !== "output_text") continue;
      text += part.text;
      for (const a of part.annotations || []) if (a.type === "url_citation") sources.push({ url: a.url, title: a.title });
    }
  }
  return { model: data.model || model, text, sources };
}

async function claude(prompt, env) {
  const model = env.AEO_ANTHROPIC_MODEL || "claude-opus-5-5";
  const messages = [{ role: "user", content: prompt }];
  let text = "";
  const sources = [];
  // A server-tool turn can pause; send the partial turn back until it ends.
  for (let turn = 0; turn < 5; turn++) {
    const data = await post(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      {
        model,
        max_tokens: 16000,
        fallbacks: "default",
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 5 }],
        messages,
      },
    );
    for (const block of data.content || []) {
      if (block.type === "text") {
        text += block.text;
        for (const c of block.citations || []) if (c.url) sources.push({ url: c.url, title: c.title });
      } else if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        // A list is a successful search; an object is an error such as max_uses_exceeded.
        for (const r of block.content) if (r.url) sources.push({ url: r.url, title: r.title });
      }
    }
    if (data.stop_reason === "refusal") throw new Error(`Claude declined: ${data.stop_details?.category || "no category"}`);
    if (data.stop_reason !== "pause_turn") return { model: data.model || model, text, sources };
    messages.push({ role: "assistant", content: data.content });
  }
  throw new Error("Claude paused five times without finishing");
}

async function perplexity(prompt, env) {
  const model = env.AEO_PERPLEXITY_MODEL || "sonar";
  const data = await post(
    "https://api.perplexity.ai/chat/completions",
    { authorization: `Bearer ${env.PERPLEXITY_API_KEY}` },
    { model, messages: [{ role: "user", content: prompt }] },
  );
  const results = data.search_results || [];
  const sources = results.length
    ? results.map((r) => ({ url: r.url, title: r.title }))
    : (data.citations || []).map((url) => ({ url }));
  return { model: data.model || model, text: data.choices?.[0]?.message?.content || "", sources };
}

// One OpenRouter key can stand in for all three. Each engine keeps its own name in the log.
// The "web" plugin turns search on; models that have their own search (Perplexity) use it.
const OPENROUTER_MODELS = {
  chatgpt: ["AEO_OPENROUTER_CHATGPT_MODEL", "openai/gpt-5"],
  claude: ["AEO_OPENROUTER_CLAUDE_MODEL", "anthropic/claude-opus-5.5"],
  perplexity: ["AEO_OPENROUTER_PERPLEXITY_MODEL", "perplexity/sonar"],
};

export function parseOpenRouter(data, fallbackModel) {
  const message = data.choices?.[0]?.message || {};
  const sources = [];
  for (const a of message.annotations || []) {
    const c = a.url_citation || a;
    if (a.type === "url_citation" && c.url) sources.push({ url: c.url, title: c.title });
  }
  for (const url of data.citations || []) sources.push({ url });
  return { model: `openrouter:${data.model || fallbackModel}`, text: message.content || "", sources };
}

function viaOpenRouter(name) {
  return async (prompt, env) => {
    const [variable, fallback] = OPENROUTER_MODELS[name];
    const model = env[variable] || fallback;
    const data = await post(
      "https://openrouter.ai/api/v1/chat/completions",
      { authorization: `Bearer ${env.AEO_OPENROUTER_API_KEY}` },
      { model, plugins: [{ id: "web" }], messages: [{ role: "user", content: prompt }] },
    );
    return parseOpenRouter(data, model);
  };
}

/** The way to ask `name` with the keys in `env`: its own key first, else OpenRouter, else null. */
export function engineFor(name, env) {
  const engine = ENGINES[name];
  if (env[engine.key]) return engine;
  if (env.AEO_OPENROUTER_API_KEY) return { key: "AEO_OPENROUTER_API_KEY", ask: viaOpenRouter(name) };
  return null;
}

export const ENGINES = {
  chatgpt: { key: "OPENAI_API_KEY", ask: chatgpt },
  claude: { key: "ANTHROPIC_API_KEY", ask: claude },
  perplexity: { key: "PERPLEXITY_API_KEY", ask: perplexity },
};

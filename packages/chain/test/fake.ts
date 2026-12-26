// Two fake providers for tests: each is a map from RPC method to a result, or to a function of the parameters.
export type Table = Record<string, unknown>;

export function providers(publicnode: Table | "down", pocket: Table | "down" = publicnode) {
  const seen: string[] = [];
  const fetcher = async (url: string, init?: { body?: string }) => {
    const table = url.includes("publicnode") ? publicnode : pocket;
    const { method, params } = JSON.parse(init!.body!);
    seen.push(`${new URL(url).hostname} ${method}`);
    if (table === "down") return new Response("down", { status: 503 });
    const entry = table[method];
    const result = typeof entry === "function" ? (entry as (p: unknown[]) => unknown)(params) : entry;
    return new Response(JSON.stringify(result === undefined ? { error: { message: `no ${method}` } } : { jsonrpc: "2.0", id: 1, result }));
  };
  return { fetcher, seen };
}

let caller = 0;
export async function ask(worker: { fetch: (r: Request, env: any) => Promise<Response> }, path: string, params: Record<string, string>, fetcher: unknown) {
  const res = await worker.fetch(new Request(`https://m.test${path}?${new URLSearchParams(params)}`, { headers: { "cf-connecting-ip": `10.2.${(caller / 250) | 0}.${++caller % 250}` } }), { FETCHER: fetcher });
  return { status: res.status, body: (await res.json()) as any };
}

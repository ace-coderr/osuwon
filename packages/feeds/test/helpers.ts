import type { KvStore } from "../src/kv.ts";
import { refreshFeed } from "../src/lists.ts";

const bytes = (s: string) => new TextEncoder().encode(s);

export function memoryKv(): KvStore & { data: Map<string, string | ArrayBuffer> } {
  const data = new Map<string, string | ArrayBuffer>();
  return {
    data,
    async get(key: string, type: string) {
      const v = data.get(key);
      if (v === undefined) return null;
      if (type === "arrayBuffer") return typeof v === "string" ? bytes(v).buffer : v;
      return typeof v === "string" ? v : new TextDecoder().decode(v);
    },
    async put(key: string, value: string | ArrayBuffer) {
      data.set(key, value);
    },
  } as any;
}


/** A world of lists as the Workers see them after a scheduled refresh: IPsum, Tor and KEV loaded into an in-memory KV. */
export const KEV_ROWS = [
  "CVE-2021-44228,Apache,Log4j2,\"Apache Log4j2 Remote Code Execution Vulnerability\",2021-12-10,\"d\",\"a\",2021-12-24,Known,,,CWE-20",
  "CVE-2014-0160,OpenSSL,OpenSSL,\"OpenSSL Information Disclosure\",2022-05-04,\"d\",\"a\",2022-05-25,Unknown,,,CWE-119",
  "CVE-2017-0144,Microsoft,SMBv1,\"Microsoft SMBv1 Remote Code Execution\",2021-11-03,\"d\",\"a\",2022-05-03,Known,,,CWE-20",
];

export async function loadedLists(extraIpsum = ""): Promise<ReturnType<typeof memoryKv>> {
  const kv = memoryKv();
  // The real level files are bare addresses, one per line, with no counts.
  const filler = Array.from({ length: 6000 }, (_, i) => `${20 + (i % 150)}.${(i * 7) % 256}.${(i * 13) % 256}.${(i % 250) + 1}`).join("\n");
  const route = (bodies: Record<string, string>) => async (url: string) => {
    const u = new URL(url);
    return new Response(bodies[u.hostname + u.pathname] ?? bodies[u.hostname], { status: 200 });
  };
  const now = new Date();
  const results = [
    await refreshFeed(kv, "ipsum", route({ "raw.githubusercontent.com/stamparm/ipsum/master/levels/2.txt": `${filler}\n185.220.101.4\n45.9.148.1\n${extraIpsum}`, "raw.githubusercontent.com/stamparm/ipsum/master/levels/3.txt": "45.9.148.1\n" }), now),
    await refreshFeed(kv, "tor", route({ "check.torproject.org": Array.from({ length: 400 }, (_, i) => `199.${i >> 8}.${i & 255}.9`).join("\n") + "\n185.220.101.4\n185.220.101.5\n" }), now),
    await refreshFeed(kv, "kev", route({ "www.cisa.gov": "cveID,x\n" + Array.from({ length: 600 }, (_, i) => `CVE-2019-${2000 + i},V,P,"N",2021-01-01,"d","a",2021-02-01,Unknown,,,CWE-1`).join("\n") + "\n" + KEV_ROWS.join("\n") + "\n" }), now),
  ];
  for (const r of results) if (!r.ok) throw new Error("test lists did not load: " + r.error);
  return kv;
}

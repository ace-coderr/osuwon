import list from "./providers.json" with { type: "json" };

export type Kind = "ns" | "mx" | "spf" | "cname" | "txt";
export interface Provider {
  vendor: string;
  service: string;
  aliases?: string[];
  ns?: string[];
  mx?: string[];
  spf?: string[];
  cname?: string[];
  txt?: string[];
}

export const PROVIDERS = list.providers as Provider[];
export const LIST_VERSION: string = list.version;
const FORWARDERS: string[] = list.spf_forwarders;

/** The list, indexed once: host suffixes looked up label by label, regular expressions and TXT prefixes tried in turn. */
function index(kind: Kind) {
  const exact = new Map<string, Provider>();
  const patterns: { re: RegExp; provider: Provider; length: number }[] = [];
  const prefixes: { prefix: string; provider: Provider }[] = [];
  for (const provider of PROVIDERS) {
    for (const pattern of provider[kind] ?? []) {
      if (pattern.startsWith("re:")) patterns.push({ re: new RegExp(pattern.slice(3)), provider, length: pattern.length });
      else if (kind === "txt") prefixes.push({ prefix: pattern, provider });
      else exact.set(pattern, provider);
    }
  }
  prefixes.sort((x, y) => y.prefix.length - x.prefix.length);
  return { exact, patterns, prefixes };
}
const INDEX = { ns: index("ns"), mx: index("mx"), spf: index("spf"), cname: index("cname"), txt: index("txt") };

const fits = (name: string, suffix: string) => name === suffix || name.endsWith(`.${suffix}`);

/** The service whose pattern this record matches. A specific name beats a general suffix. */
export function matchRecord(kind: Kind, value: string): Provider | null {
  // Some TXT values are published with stray quotes around them.
  const v = value.toLowerCase().replace(/^["'\s]+/, "");
  const { exact, patterns, prefixes } = INDEX[kind];
  if (kind === "txt") {
    const hit = prefixes.find((x) => v.startsWith(x.prefix));
    if (hit) return hit.provider;
  } else {
    // Longest suffix first: the whole name, then each shorter run of labels.
    for (let at = 0; at >= 0; at = v.indexOf(".", at) + 1 || -1) {
      const found = exact.get(v.slice(at));
      if (found) {
        const longer = patterns.find((x) => x.length > v.length - at && x.re.test(v));
        return longer ? longer.provider : found;
      }
    }
  }
  return patterns.find((x) => x.re.test(v))?.provider ?? null;
}

/** Services named by a query: the vendor, the service or one of its other names, matched whole and without regard to case. */
export function findProviders(query: string): Provider[] {
  const q = query.trim().toLowerCase();
  return PROVIDERS.filter((p) => [p.vendor, p.service, ...(p.aliases ?? [])].some((n) => n.toLowerCase() === q));
}

/** An SPF name that only passes on other senders' records, so what it includes is worth reading too. */
export const forwards = (name: string) => FORWARDERS.some((f) => fits(name, f));

/** A company whose name is the first label of a host, such as microsoft.com: asked as a host, it would miss that company's other names. */
export const vendorNamed = (hostName: string) => PROVIDERS.find((p) => p.vendor.toLowerCase() === hostName.split(".")[0])?.vendor ?? null;

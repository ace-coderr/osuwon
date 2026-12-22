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

const compiled = new Map<string, RegExp>();
const fits = (name: string, pattern: string) => {
  if (!pattern.startsWith("re:")) return name === pattern || name.endsWith(`.${pattern}`);
  let re = compiled.get(pattern);
  if (!re) compiled.set(pattern, (re = new RegExp(pattern.slice(3))));
  return re.test(name);
};

/** The service whose pattern this record matches. The longest pattern wins, so a specific name beats a general suffix. */
export function matchRecord(kind: Kind, value: string): Provider | null {
  // Some TXT values are published with stray quotes around them.
  const v = value.toLowerCase().replace(/^["'\s]+/, "");
  let best: Provider | null = null;
  let length = 0;
  for (const provider of PROVIDERS) {
    for (const pattern of provider[kind] ?? []) {
      const hit = kind === "txt" && !pattern.startsWith("re:") ? v.startsWith(pattern) : fits(v, pattern);
      if (hit && pattern.length > length) {
        best = provider;
        length = pattern.length;
      }
    }
  }
  return best;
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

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

const compiled = new Map<string, RegExp>();
const fits = (name: string, pattern: string) => {
  if (!pattern.startsWith("re:")) return name === pattern || name.endsWith(`.${pattern}`);
  let re = compiled.get(pattern);
  if (!re) compiled.set(pattern, (re = new RegExp(pattern.slice(3))));
  return re.test(name);
};

/** The service whose pattern this record matches. The longest pattern wins, so a specific name beats a general suffix. */
export function matchRecord(kind: Kind, value: string): Provider | null {
  const v = value.toLowerCase();
  let best: Provider | null = null;
  let length = 0;
  for (const provider of PROVIDERS) {
    for (const pattern of provider[kind] ?? []) {
      const hit = kind === "txt" ? v.startsWith(pattern) : fits(v, pattern);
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

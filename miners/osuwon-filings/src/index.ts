import { unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { companyFromText, enoughFor, findCompany, olderFiles, readPeriod, readRecord, titleOf, urlOf, type Read } from "./logic.ts";

export interface Env extends CoreEnv {
  /** A contact address, set as a Worker secret. SEC's fair access rules require one in the User-Agent. */
  SEC_CONTACT?: string;
  FETCHER?: Fetcher;
}

const SHOWN = 40;
const LIMITS = [
  "US filings only: what companies have filed with the US Securities and Exchange Commission (EDGAR). Filings made to other countries' regulators are not covered.",
  "The count is every submission EDGAR lists under the company with a filing date in the period: all form types, amendments included, and the Forms 3, 4, 5 and 144 that insiders file about the company.",
  "Companies are found by the name or ticker of SEC's list of listed companies. A product, a private company or a fund without a ticker is not found.",
  "Only the registrant SEC lists today is counted. A company that reorganised can have its earlier filings under an older registrant number.",
];
let companies: { at: number; text: string } | null = null;

async function sec(url: string, env: Env, maxBytes: number, cacheTtl: number, enough?: (piece: string, soFar: () => string) => boolean): Promise<string> {
  // The form SEC's access page gives: a name, then the contact address. Nothing else goes in it.
  const headers = { "user-agent": `Osuwon Filings ${env.SEC_CONTACT!.trim()}`, accept: "application/json" };
  const res = await safeFetch(url, { allow: ["www.sec.gov", "data.sec.gov"], timeoutMs: 9_000, maxBytes, cacheTtl, headers, enough, fetcher: env.FETCHER });
  // A refusal is said as one, never read as an empty record. SEC also refuses with a web page in place of the file.
  // No retry here: SEC lets a limited client back only after 10 minutes under its limit, and the node already asks three times.
  if (res.status === 429 || res.status === 403 || (res.status === 200 && res.text.trimStart().startsWith("<"))) {
    throw unavailable(`SEC refused the request (${res.status} from ${new URL(url).hostname}). No filings were read, so this says nothing about whether any were filed; try again later`);
  }
  if (res.status !== 200) throw upstreamError(`SEC answered ${res.status}`);
  return res.text;
}

export const miner = createMiner<Env>({
  miner: "osuwon-filings",
  version: "1.0.0",
  intent: "REGULATORY_FILING_MONITOR_GENERAL",
  path: "/filings",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 20_000,
  browser: true,
  flat: true,
  health: (env) => ({ upstreams: ["www.sec.gov", "data.sec.gov"], contact_set: Boolean(env.SEC_CONTACT?.trim()) }),
  async answer(params, env) {
    const text = requireText(params, "entity", 256);
    const asked = requireText(params, "period", 100);
    if (!env.SEC_CONTACT?.trim()) throw unavailable("SEC requires a contact address with every request and none is set for this miner yet");
    const period = readPeriod(asked);
    const name = companyFromText(text) || text;
    const inputs = { entity: text, period: asked };
    const method = "Finds the company in SEC's list, reads its EDGAR submission record and counts the filings dated in the period. No language model.";
    const source = { name: "SEC EDGAR, company submissions", licence: "US government data, free to access and reuse" };
    if (!companies || Date.now() - companies.at > 86_400_000) companies = { at: Date.now(), text: await sec("https://www.sec.gov/files/company_tickers.json", env, 2_000_000, 86_400) };
    const company = findCompany(companies.text, name);
    const empty = { filing_count: null, filings: [] as string[], urls: [] as string[] };
    const span = `from ${period.from} to ${period.to}${period.assumed ? ` (the period "${asked}" was not understood, so the last 12 months are used)` : ""}`;
    if (!company) {
      return { inputs, method, limits: LIMITS, sources: [{ ...source, url: "https://www.sec.gov/files/company_tickers.json" }], result: { answer: `No filing count is given: SEC's list of listed companies has no company called "${name}". This miner covers US SEC filings by listed companies only; for a product, name the company that makes it.`, entity: name, ...empty, cik: null, period_from: period.from, period_to: period.to, forms: null } };
    }
    const sources = [{ ...source, url: `https://data.sec.gov/submissions/CIK${String(company.cik).padStart(10, "0")}.json` }];
    const about = { entity: company.title, cik: company.cik, period_from: period.from, period_to: period.to };
    if (period.to < "1993-01-01") {
      return { inputs, method, sources, limits: LIMITS, result: { answer: `No filing count is given for ${company.title} ${span}: EDGAR's electronic records start in 1993.`, ...about, ...empty, forms: null } };
    }
    const record = await sec(sources[0]!.url, env, 12_000_000, 600, enoughFor(period.from));
    const read: Read = readRecord(record, period.from, period.to, SHOWN);
    let { count } = read;
    let unread = false;
    // Older filings are in further files. One wholly inside the period is counted by its own total; at most two are opened.
    let opened = 0;
    for (const file of olderFiles(record)) {
      if (file.filingTo < period.from || file.filingFrom > period.to) continue;
      const whole = file.filingFrom >= period.from && file.filingTo <= period.to;
      if (opened < 2 && (!whole || read.filings.length < SHOWN)) {
        opened++;
        const older = readRecord(await sec(`https://data.sec.gov/submissions/${encodeURIComponent(file.name)}`, env, 12_000_000, 86_400), period.from, period.to, SHOWN - read.filings.length);
        count += older.count;
        read.filings.push(...older.filings);
        for (const [form, n] of older.forms) read.forms.set(form, (read.forms.get(form) ?? 0) + n);
      } else if (whole) count += file.filingCount;
      else unread = true;
    }
    // Where the registrant's record begins: a new holding company has nothing from before it was formed.
    const earliest = [read.earliest, ...olderFiles(record).map((f) => f.filingFrom)].filter((d): d is string => Boolean(d)).sort()[0];
    const begins = earliest && earliest > period.from ? ` EDGAR's record for this registrant begins on ${earliest}, so nothing before that is counted.` : "";
    if (earliest && earliest > period.to) {
      return { inputs, method, sources, limits: LIMITS, result: { answer: `No filing count is given for ${company.title} ${span}: EDGAR's record for this registrant begins on ${earliest}. A company that reorganised has its earlier filings under an older registrant number.`, ...about, ...empty, forms: null } };
    }
    const forms = Object.fromEntries([...read.forms].sort((a, b) => b[1] - a[1]).slice(0, 8));
    const most = Object.entries(forms).slice(0, 3).map(([form, n]) => `${n} of Form ${form}`).join(", ");
    return {
      inputs, method, sources, limits: LIMITS,
      result: {
        answer: `${company.title} has ${unread ? "at least " : ""}${count} US SEC filing${count === 1 ? "" : "s"} dated ${span}${count ? `, among them ${most}; the newest is ${titleOf(read.filings[0]!)}` : ""}. This counts every form type, including insiders' Forms 3, 4 and 5, and covers US filings only.${begins}`,
        entity: company.title,
        filing_count: count,
        filings: read.filings.map(titleOf),
        urls: read.filings.map((f) => urlOf(company.cik, f)),
        cik: company.cik,
        period_from: period.from,
        period_to: period.to,
        forms,
      },
    };
  },
});

export default { fetch: miner.fetch };

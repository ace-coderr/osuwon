import { unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { companyFromText, findCompany, olderFiles, readPeriod, readRecord, titleOf, urlOf, type Read } from "./logic.ts";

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
];
let companies: { at: number; text: string } | null = null;

async function sec(url: string, env: Env, maxBytes: number, cacheTtl: number): Promise<string> {
  const headers = { "user-agent": `osuwon-filings/1.0 github.com/ace-coderr/osuwon ${env.SEC_CONTACT!.trim()}`, accept: "application/json" };
  const res = await safeFetch(url, { allow: ["www.sec.gov", "data.sec.gov"], timeoutMs: 9_000, maxBytes, cacheTtl, headers, fetcher: env.FETCHER });
  if (res.status === 429 || res.status === 403) throw unavailable("SEC is refusing requests just now; try again later");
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
    const record = await sec(sources[0]!.url, env, 12_000_000, 600);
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
    const forms = Object.fromEntries([...read.forms].sort((a, b) => b[1] - a[1]).slice(0, 8));
    const most = Object.entries(forms).slice(0, 3).map(([form, n]) => `${n} of Form ${form}`).join(", ");
    return {
      inputs, method, sources, limits: LIMITS,
      result: {
        answer: `${company.title} has ${unread ? "at least " : ""}${count} US SEC filing${count === 1 ? "" : "s"} dated ${span}${count ? `, among them ${most}; the newest is ${titleOf(read.filings[0]!)}` : ""}. This counts every form type, including insiders' Forms 3, 4 and 5, and covers US filings only.`,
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

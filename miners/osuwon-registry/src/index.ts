import { invalidInput, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { choose, inJurisdiction, isLei, isRegisterNumber, jurisdictionCode, otherSpelling, readRecord, withForms, type Choice, type Entity } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const API = "https://api.gleif.org/api/v1/lei-records";
const NOT_EVERY_COMPANY = "GLEIF lists only organisations that hold a Legal Entity Identifier. Not being in GLEIF does not mean a company does not exist.";

/** The records of one reply; `total` is how many GLEIF says match, which can be more than it sent. */
async function gleif(path: string, env: Env): Promise<any[] & { total?: number }> {
  const res = await safeFetch(`${API}${path}`, { allow: ["api.gleif.org"], timeoutMs: 8_000, maxBytes: 900_000, cacheTtl: 900, headers: { accept: "application/vnd.api+json", "user-agent": "osuwon-registry/1.0 (+https://github.com/ace-coderr/osuwon)" }, fetcher: env.FETCHER });
  if (res.status === 404) return [];
  if (res.status === 429) throw unavailable("GLEIF is limiting requests just now; try again shortly");
  if (res.status !== 200) throw upstreamError(`GLEIF answered ${res.status}`);
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError("GLEIF sent an answer that is not JSON");
  }
  if (body?.data === undefined) throw upstreamError("GLEIF sent an answer in an unknown shape");
  return Object.assign(Array.isArray(body.data) ? body.data : [body.data], { total: body.meta?.pagination?.total as number | undefined });
}

const query = (filters: Record<string, string>, size: number) =>
  `?${Object.entries(filters).map(([k, v]) => `filter%5B${k}%5D=${encodeURIComponent(v)}`).join("&")}&page%5Bsize%5D=${size}`;

/** Both searches GLEIF offers: by legal name, and over every name it holds. */
async function byName(name: string, jurisdiction: string | null, env: Env, both = true): Promise<{ found: Entity[]; unread: number }> {
  // GLEIF's filter takes a jurisdiction as written: "US" would miss "US-DE", so the United States is narrowed here instead.
  const where: Record<string, string> = jurisdiction && jurisdiction !== "US" ? { "entity.jurisdiction": jurisdiction } : {};
  const searches = await Promise.allSettled([gleif(query({ "entity.legalName": name, ...where }, 60), env), ...(both ? [gleif(query({ fulltext: name, ...where }, 30), env)] : [])]);
  const ok = searches.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (!ok.length) throw (searches[0] as PromiseRejectedResult).reason;
  const legal = searches[0]!.status === "fulfilled" ? searches[0]!.value : null;
  return { found: [...new Map(ok.flat().map((d) => readRecord(d)).map((e) => [e.lei, e])).values()], unread: Math.max(0, (legal?.total ?? 0) - (legal?.length ?? 0)) };
}

const brief = (e: Entity) => ({
  legal_name: e.legal_name,
  registration_id: e.lei,
  jurisdiction: e.jurisdiction,
  active: activeOf(e),
  lei_status: e.lei_status,
  registry_number: e.registry_number,
});
const activeOf = (e: Entity) => (e.entity_status === "ACTIVE" ? true : e.entity_status === "INACTIVE" ? false : null);

/** A candidate as offered in a sentence, with an English name beside one written in another script. */
function offer(c: Entity): string {
  const english = /\p{Script=Latin}/u.test(c.legal_name) ? undefined : c.other_names.find((n) => /^[\x20-\x7e]+$/.test(n));
  return `${c.legal_name}${english ? ` (${english})` : ""}, ${c.jurisdiction ?? "jurisdiction not stated"}, LEI ${c.lei}${c.entity_status === "ACTIVE" ? "" : ", not active"}`;
}

export const miner = createMiner<Env>({
  miner: "osuwon-registry",
  version: "1.0.0",
  intent: "CORPORATE_REGISTRY_LOOKUP_GENERAL",
  path: "/registry",
  maxBodyBytes: 4_000,
  perMinute: 20,
  deadlineMs: 15_000,
  browser: true,
  health: () => ({ upstreams: ["api.gleif.org"] }),
  async answer(params, env) {
    const company = requireText(params, "company", 200).replace(/^["'“]+|["'”]+$/g, "").trim();
    if (!company) throw invalidInput("company is required");
    const where = params.jurisdiction?.trim();
    // "Delaware, USA" is read from its first part when the whole is not a name we know.
    const jurisdiction = where ? (jurisdictionCode(where.slice(0, 60)) ?? jurisdictionCode(where.slice(0, 60).split(",")[0]!)) : null;
    if (where && !jurisdiction) throw invalidInput(`jurisdiction "${where.slice(0, 40)}" is not recognised; send a country name or code, such as GB, United States or US-DE`);

    let choice: Choice;
    let how: "lei" | "registry_number" | null = null;
    let unread = 0;
    let formsUnasked = false;
    const code = company.toUpperCase().replace(/\s/g, "");
    if (isLei(code)) {
      const found = (await gleif(`/${code}`, env)).map(readRecord);
      how = found.length ? "lei" : null;
      choice = { match: found.length ? "exact_name" : "none", chosen: found[0] ?? null, ambiguous: false, candidates: [] };
    } else {
      const numbered = isRegisterNumber(company) ? (await gleif(query({ "entity.registeredAs": company }, 30), env)).map(readRecord).filter((e) => inJurisdiction(e, jurisdiction)) : [];
      if (numbered.length) {
        how = "registry_number";
        choice = numbered.length === 1 ? { match: "exact_name", chosen: numbered[0]!, ambiguous: false, candidates: [] } : { match: "exact_name", chosen: null, ambiguous: true, candidates: numbered.slice(0, 5) };
      } else {
        const searched = await byName(company, jurisdiction, env);
        unread = searched.unread;
        choice = choose(company, searched.found, jurisdiction);
        // GLEIF searches the text as written: "Nestlé SA" does not find "NESTLÉ S.A.", nor "Ltd" "Limited".
        const other = choice.match === "exact_name" ? null : otherSpelling(company);
        if (other) {
          const again = await byName(other, jurisdiction, env, false);
          const all = [...new Map([...searched.found, ...again.found].map((e) => [e.lei, e])).values()];
          choice = choose(company, all, jurisdiction);
          unread += again.unread;
          searched.found = all;
        }
        // "Apple" alone: ask for "Apple Inc", "Apple Ltd" and the rest, which a page of "Apple ..." names may not hold.
        const forms = withForms(company);
        if (forms) {
          const narrowed: Record<string, string> = jurisdiction && jurisdiction !== "US" ? { "entity.jurisdiction": jurisdiction } : {};
          const formed = await gleif(query({ "entity.legalName": forms.join(","), ...narrowed }, 100), env).catch(() => null);
          if (formed) choice = choose(company, [...new Map([...searched.found, ...formed.map(readRecord)].map((e) => [e.lei, e])).values()], jurisdiction);
          else formsUnasked = true;
        }
      }
    }

    const e = choice.chosen;
    const match = how ?? choice.match;
    const at = jurisdiction ? ` in ${jurisdiction}` : "";
    const state = e && (e.entity_status === "ACTIVE" ? "active" : e.entity_status === "INACTIVE" ? "not active" : "of unstated status");
    const formed = choice.with_form ?? [];
    // A name that no record has in full is answered with the likely companies by name, not with "not found" alone.
    const offered = (formed.length ? formed : choice.candidates).slice(0, 3);
    const named = offered.map(offer).join("; ");
    const more = (formed.length || choice.candidates.length) - offered.length;
    const list = `${offered.length === 1 ? "Likely company" : "Likely companies"} for "${company}"${at}: ${named}${more > 0 ? `; and ${more} more in candidates` : ""}.`;
    const next = "Send the full legal name, LEI or register number to confirm.";
    const reason = formed.length
      ? `${list} ${formed.length === 1 ? "It is that name with a legal form, so it is offered and not taken as confirmed." : "Each is that name with a legal form, and none is picked."}${choice.literal ? ` GLEIF also has ${choice.literal} record${choice.literal === 1 ? "" : "s"} named exactly "${company}".` : ` No GLEIF record is named exactly "${company}".`} ${next}`
      : e
      ? `${e.legal_name} is ${state}. LEI ${e.lei}${e.registry_number ? `, register number ${e.registry_number}` : ""}, jurisdiction ${e.jurisdiction ?? "not stated"}.${e.lei_status === "ISSUED" ? "" : ` Its LEI record is ${e.lei_status.toLowerCase()}, so these details may be out of date.`}${how ? "" : match === "exact_name" && e.legal_name.toLowerCase() !== company.toLowerCase() ? ` Matched "${company}" ignoring case, accents, punctuation and how the legal form is written, or by another name GLEIF holds.` : ""}`
      : choice.ambiguous
        ? `Several records in GLEIF${at} are named "${company}" and none is singled out. They are listed as candidates; send the LEI or register number.`
        : choice.candidates.length
          ? `${list} ${offered.length === 1 ? "The name is similar" : "The names are similar"} but not the same, so none is assumed to be the company meant. ${next}`
          : `GLEIF has no record${at} matching "${company}". ${NOT_EVERY_COMPANY}`;

    const sources: Source[] = e
      ? [{ name: `GLEIF LEI record: ${e.legal_name}`, url: `${API}/${e.lei}`, date: e.last_updated ?? undefined, licence: "CC0 1.0" }]
      : [{ name: "GLEIF LEI records API", url: API, licence: "CC0 1.0" }];
    const sameName = e && !how && choice.candidates.length ? ` ${choice.candidates.length} other record${choice.candidates.length === 1 ? "" : "s"} of this name, not active, ${choice.candidates.length === 1 ? "is" : "are"} listed as candidates.` : "";
    return {
      inputs: { company, ...(where && { jurisdiction: where }) },
      sources,
      method: "Looks the name, LEI or register number up in GLEIF's records. A name must match in full, ignoring case, accents, punctuation and how the legal form is written (Ltd or Limited, AG or Aktiengesellschaft); a similar name is only listed. No language model.",
      result: {
        found: Boolean(e),
        match: e || choice.ambiguous ? match : choice.match,
        ambiguous: choice.ambiguous,
        legal_name: e?.legal_name ?? null,
        registration_id: e?.lei ?? null,
        registry_number: e?.registry_number ?? null,
        registry_authority: e?.registry_authority ?? null,
        active: e ? activeOf(e) : null,
        entity_status: e?.entity_status ?? null,
        lei_status: e?.lei_status ?? null,
        jurisdiction: e?.jurisdiction ?? null,
        registered_address: e?.registered_address ?? null,
        headquarters_address: e?.headquarters_address ?? null,
        incorporated: e?.incorporated ?? null,
        other_names: e?.other_names.slice(0, 5) ?? [],
        candidates: choice.candidates.map(brief),
        reason: `${reason}${sameName}`,
      },
      limits: [
        NOT_EVERY_COMPANY,
        "GLEIF is an index of identifiers, not the company register itself: it holds no directors, shareholders or beneficial owners.",
        "Details are as the LEI record was last updated. A lapsed record has not been renewed and may be out of date.",
        "register number and authority are as GLEIF records them; the authority is its registration authority code (RA list).",
        ...(formsUnasked ? ["GLEIF could not be asked for this name with legal forms just now, so such a record may be missing from the candidates."] : []),
        ...(unread ? [`${unread} more records matched the name search than were compared. Send the jurisdiction, LEI or register number to be sure.`] : []),
      ],
    };
  },
});

export default { fetch: miner.fetch };

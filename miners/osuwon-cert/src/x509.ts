/** Just enough of X.509 (DER) to say who issued a certificate, to whom, for which names and for how long. */

interface Tlv {
  tag: number;
  /** Whole element, header included. */
  all: Uint8Array;
  body: Uint8Array;
}

function elements(bytes: Uint8Array): Tlv[] {
  const out: Tlv[] = [];
  for (let at = 0; at + 2 <= bytes.length; ) {
    let length = bytes[at + 1], head = 2;
    if (length & 0x80) {
      const count = length & 0x7f;
      if (count < 1 || count > 3) throw new Error("unsupported DER length");
      length = 0;
      for (let i = 0; i < count; i++) length = (length << 8) | bytes[at + 2 + i];
      head += count;
    }
    if (at + head + length > bytes.length) throw new Error("truncated DER");
    out.push({ tag: bytes[at], all: bytes.subarray(at, at + head + length), body: bytes.subarray(at + head, at + head + length) });
    at += head + length;
  }
  return out;
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Control characters are dropped: these strings come from whoever made the certificate. */
const string = (tlv: Tlv) => new TextDecoder(tlv.tag === 0x1e ? "utf-16be" : "utf-8").decode(tlv.body).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "").slice(0, 200);

const OID = { cn: "550403", org: "55040a", country: "550406", san: "551d11" };

function name(tlv: Tlv): { cn: string | null; org: string | null; country: string | null } {
  const found: Record<string, string> = {};
  for (const set of elements(tlv.body)) {
    for (const pair of elements(set.body)) {
      const [oid, value] = elements(pair.body);
      if (oid && value) found[hex(oid.body)] = string(value);
    }
  }
  return { cn: found[OID.cn] ?? null, org: found[OID.org] ?? null, country: found[OID.country] ?? null };
}

function time(tlv: Tlv): Date {
  let text = new TextDecoder().decode(tlv.body);
  if (tlv.tag === 0x17) text = (Number(text.slice(0, 2)) < 50 ? "20" : "19") + text;
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(text);
  if (!m) throw new Error("unreadable certificate date");
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)));
}

export interface Certificate {
  subject: ReturnType<typeof name>;
  issuer: ReturnType<typeof name>;
  /** True when the issuer field is byte for byte the subject field. */
  selfIssued: boolean;
  notBefore: Date;
  notAfter: Date;
  /** DNS names and IPv4 addresses from the subject alternative name. */
  names: string[];
}

export function parseCertificate(der: Uint8Array): Certificate {
  const [certificate] = elements(der);
  const tbs = elements(elements(certificate.body)[0].body);
  const at = tbs[0].tag === 0xa0 ? 1 : 0;
  const issuer = tbs[at + 2], validity = elements(tbs[at + 3].body), subject = tbs[at + 4];
  const names: string[] = [];
  const extensions = tbs.find((t) => t.tag === 0xa3);
  for (const ext of extensions ? elements(elements(extensions.body)[0].body) : []) {
    const parts = elements(ext.body);
    if (hex(parts[0].body) !== OID.san) continue;
    // Public certificates carry at most a few thousand names; more is not worth reading.
    for (const general of elements(elements(parts[parts.length - 1].body)[0].body).slice(0, 4000)) {
      if (general.tag === 0x82) names.push(string({ ...general, tag: 0x16 }).toLowerCase());
      if (general.tag === 0x87 && general.body.length === 4) names.push([...general.body].join("."));
    }
  }
  return { subject: name(subject), issuer: name(issuer), selfIssued: hex(issuer.all) === hex(subject.all), notBefore: time(validity[0]), notAfter: time(validity[1]), names };
}

/** A wildcard stands for exactly one label, the leftmost. */
export function covers(names: string[], host: string): boolean {
  return names.some((n) => n === host || (n.startsWith("*.") && host.slice(host.indexOf(".") + 1) === n.slice(2) && host.indexOf(".") > 0));
}

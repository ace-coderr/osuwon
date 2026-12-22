import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { judge, parseHost, platformVerdict } from "../src/logic.ts";
import { clientHello, hedged, parseServerFlight, type TlsSocket } from "../src/tls.ts";
import { covers, parseCertificate } from "../src/x509.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { CA, FAR, LEAF, OLD, SELF } from "./certs.ts";

const der = (b64: string) => new Uint8Array(Buffer.from(b64, "base64"));
const NOW = new Date("2026-12-22T12:00:00Z");
const u24 = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** What a TLS 1.2 server sends first: ServerHello, Certificate, ServerHelloDone, in records of at most `size` bytes. */
function flight(chain: string[], size = 16000): Uint8Array {
  const message = (type: number, body: number[]) => [type, ...u24(body.length), ...body];
  const list = chain.flatMap((c) => [...u24(der(c).length), ...der(c)]);
  const bytes = [...message(2, [3, 3, ...Array(32).fill(0), 0, 0xc0, 0x2b, 0]), ...message(11, [...u24(list.length), ...list]), ...message(14, [])];
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += size) {
    const part = bytes.slice(i, i + size);
    out.push(22, 3, 3, part.length >> 8, part.length & 255, ...part);
  }
  return new Uint8Array(out);
}

/** A socket that answers with the given bytes, a few at a time. */
const socket = (bytes: Uint8Array, step = 700): TlsSocket => ({
  writable: new WritableStream(),
  readable: new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += step) c.enqueue(bytes.slice(i, i + step));
      c.close();
    },
  }),
  close() {},
});

const ask = async (host: string, status: number | "down", chain: string[] | "refused" | Uint8Array) => {
  const fetched: string[] = [];
  const res = await miner.fetch(new Request(`https://m.test/cert?host=${encodeURIComponent(host)}`), {
    FETCHER: async (u: string) => {
      fetched.push(u);
      if (status === "down") throw new TypeError("down");
      return new Response(null, { status });
    },
    CONNECT: async () => {
      if (chain === "refused") throw new Error("proxy request failed");
      return socket(chain instanceof Uint8Array ? chain : flight(chain));
    },
  });
  return { status: res.status, body: (await res.json()) as any, fetched };
};

test("certificates are read: issuer, subject, names and dates, in both date forms", () => {
  const leaf = parseCertificate(der(LEAF));
  assert.deepEqual([leaf.subject.cn, leaf.issuer.cn, leaf.issuer.org, leaf.issuer.country], ["leaf.example.org", "Test Root", "Test Authority", "NG"]);
  assert.deepEqual([leaf.notBefore.toISOString(), leaf.notAfter.toISOString()], ["2026-01-01T00:00:00.000Z", "2030-01-01T00:00:00.000Z"]);
  assert.equal(leaf.selfIssued, false);
  assert.equal(parseCertificate(der(FAR)).notAfter.toISOString(), "2053-01-01T00:00:00.000Z");
  const self = parseCertificate(der(SELF));
  assert.equal(self.selfIssued, true);
  assert.deepEqual(self.names, ["self.example.org", "*.wild.example.org", "192.0.2.7"]);
});

test("a wildcard covers one label and no more", () => {
  const names = ["*.badssl.com"];
  assert.ok(covers(names, "expired.badssl.com"));
  assert.ok(!covers(names, "wrong.host.badssl.com"));
  assert.ok(!covers(names, "badssl.com"));
});

test("the server's first messages are put back together from records, and alerts are explained", () => {
  assert.equal(parseServerFlight(flight([LEAF, CA], 100))?.length, 2);
  assert.equal(parseServerFlight(flight([LEAF, CA]).slice(0, 200)), null);
  assert.throws(() => parseServerFlight(new Uint8Array([21, 3, 3, 0, 2, 2, 70])), /TLS 1\.3/);
  assert.throws(() => parseServerFlight(new TextEncoder().encode("HTTP/1.1 400 Bad Request")), /did not answer with TLS/);
  const hello = clientHello("example.org");
  assert.deepEqual([hello[0], hello[5]], [22, 1]);
  assert.ok(Buffer.from(hello).includes("example.org"));
});

test("further reads start only while the earlier ones are silent, and the first answer wins", async () => {
  let calls = 0;
  const thirdAnswers = () => new Promise<number>((done) => setTimeout(done, ++calls < 3 ? 500 : 5, calls));
  assert.equal(await hedged(thirdAnswers, [20, 40]), 3);
  calls = 0;
  assert.equal(await hedged(async () => ++calls, [20, 40]), 1);
  await assert.rejects(hedged(async () => { calls++; throw new Error("refused"); }, [20, 40]), /refused/);
  await new Promise((done) => setTimeout(done, 70));
  assert.equal(calls, 2);
  // One read that fails does not end it while another is still waiting.
  calls = 0;
  const firstFails = () => (++calls === 1 ? new Promise<number>((_, no) => setTimeout(no, 40, new Error("late"))) : new Promise<number>((done) => setTimeout(done, 60, calls)));
  assert.equal(await hedged(firstFails, [20]), 2);
});

test("the host is taken from a name or a link, and only public names pass", () => {
  assert.equal(parseHost("GitHub.com."), "github.com");
  assert.equal(parseHost("https://example.org/a?b=1"), "example.org");
  assert.equal(parseHost("bücher.de"), "xn--bcher-kva.de");
  for (const bad of ["127.0.0.1", "[::1]", "localhost", "intranet", "router.local", "a.example:8443", "user@host.com", "x y.com", "2130706433"]) assert.throws(() => parseHost(bad), (e: any) => e.code === "invalid_input", bad);
});

test("Cloudflare's status is read: 526 rejects, the other failures are no verdict", () => {
  assert.equal(platformVerdict(526), "rejected");
  for (const s of [521, 522, 525, 530]) assert.equal(platformVerdict(s), "unknown");
  for (const s of [200, 301, 403, 404, 500, 503]) assert.equal(platformVerdict(s), "accepted");
});

test("the four fixed scoring questions, as the live Worker saw them on 2026-12-22", async () => {
  for (const host of ["google.com", "github.com"]) {
    const { body } = await ask(host, 200, "refused");
    assert.equal(body.result.certificate_valid, true, host);
    assert.equal(body.result.certificate, null);
    assert.match(body.result.certificate_note, /behind Cloudflare/);
  }
  const good = await ask("leaf.example.org", 200, [LEAF, CA]);
  assert.equal(await verifyEnvelope(good.body), true);
  assert.equal(good.body.intent, "SSL_VERIFICATION_CERT");
  assert.equal(good.body.result.verdict, "valid");
  assert.equal(good.body.result.certificate.issuer_organisation, "Test Authority");
  assert.equal(good.body.result.certificate.chain_length, 2);
  assert.ok(good.body.result.certificate.days_to_expiry > 1000);
  assert.deepEqual(good.fetched, ["https://leaf.example.org/"]);

  const expired = (await ask("old.example.org", 526, [OLD, CA])).body.result;
  assert.deepEqual([expired.certificate_valid, expired.reason_code], [false, "expired"]);
  assert.match(expired.reason, /expired on 2021-03-01/);
  assert.ok(expired.certificate.days_to_expiry < 0);
  const self = (await ask("self.example.org", 526, [SELF])).body.result;
  assert.deepEqual([self.certificate_valid, self.reason_code], [false, "self_signed"]);
});

test("wrong host, untrusted, and a refusal that cannot be explained", async () => {
  assert.equal((await ask("other.example.org", 526, [LEAF, CA])).body.result.reason_code, "wrong_host");
  assert.equal((await ask("leaf.example.org", 526, [LEAF, CA])).body.result.reason_code, "untrusted");
  const blind = (await ask("leaf.example.org", 526, "refused")).body.result;
  assert.deepEqual([blind.certificate_valid, blind.reason_code, blind.certificate], [false, "unknown", null]);
  assert.match(blind.reason, /cannot be determined/);
});

test("a certificate sent without its intermediate is invalid even when the platform accepts it", async () => {
  const r = (await ask("leaf.example.org", 200, [LEAF])).body.result;
  assert.deepEqual([r.certificate_valid, r.reason_code, r.certificate.chain_length], [false, "incomplete_chain", 1]);
  assert.match(r.reason, /without the intermediate/);
});

test("a certificate that is plainly wrong is invalid whatever the platform said, and nothing is guessed", async () => {
  assert.equal((await ask("old.example.org", 200, [OLD, CA])).body.result.certificate_valid, false);
  assert.equal((await ask("old.example.org", "down", [OLD, CA])).body.result.reason_code, "expired");
  for (const [status, chain] of [["down", "refused"], [522, "refused"], ["down", [LEAF, CA]]] as const) {
    const r = await ask("leaf.example.org", status, chain === "refused" ? chain : [...chain]);
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, "host_unreachable");
  }
});

test("garbage from a server does not break the answer", async () => {
  for (const bytes of [new Uint8Array(0), new TextEncoder().encode("SSH-2.0-OpenSSH"), new Uint8Array([22, 3, 3, 0, 8, 11, 0, 0, 4, 0, 0, 9, 9])]) {
    const r = await ask("leaf.example.org", 200, bytes);
    assert.equal(r.status, 200);
    assert.equal(r.body.result.certificate, null);
  }
});

test("a missing or bad host is a typed error", () => {
  assert.equal(judge("a.com", "accepted", null, NOW).valid, true);
  return Promise.all([ask("", 200, "refused"), ask("10.0.0.1", 200, "refused")]).then((all) => {
    for (const r of all) assert.deepEqual([r.status, r.body.error.code, r.fetched.length], [400, "invalid_input", 0]);
  });
});

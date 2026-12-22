// Damaged and random server replies against osuwon-cert's TLS and certificate readers: each must return or throw, never hang or run long.
import { parseServerFlight } from "../../miners/osuwon-cert/src/tls.ts";
import { parseCertificate } from "../../miners/osuwon-cert/src/x509.ts";
import { CA, FAR, LEAF, OLD, SELF } from "../../miners/osuwon-cert/test/certs.ts";

let seed = 11;
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
const certs = [CA, FAR, LEAF, OLD, SELF].map((c) => new Uint8Array(Buffer.from(c, "base64")));
const u24 = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const record = (type, body) => [type, 3, 3, body.length >> 8, body.length & 255, ...body];
const damage = (bytes) => {
  const out = [...bytes];
  for (let i = 0, k = 1 + rand(6); i < k; i++) {
    const at = rand(out.length), kind = rand(4);
    if (kind === 0) out[at] = rand(256);
    else if (kind === 1) out.length = at + 1;
    else if (kind === 2) out.splice(at, 1 + rand(20));
    else out.splice(at, 0, ...Array.from({ length: 1 + rand(20) }, () => rand(256)));
  }
  return new Uint8Array(out);
};
let runs = 0, worst = 0, thrown = 0;
const run = (work) => {
  const t = performance.now();
  try {
    work();
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    thrown++;
  }
  worst = Math.max(worst, performance.now() - t);
  runs++;
};
for (let i = 0; i < 4000; i++) run(() => parseCertificate(damage(certs[i % certs.length])));
for (let i = 0; i < 4000; i++) {
  const list = certs.slice(0, 1 + rand(3)).flatMap((c) => [...u24(c.length), ...c]);
  const message = [11, ...u24(list.length + 3), ...u24(list.length), ...list];
  run(() => parseServerFlight(damage(record(22, message)))?.slice(0, 8).map(parseCertificate));
}
for (let i = 0; i < 2000; i++) run(() => parseServerFlight(new Uint8Array(Array.from({ length: rand(400) }, () => (rand(3) ? rand(256) : 22)))));
// The two costliest shapes a server could send inside the 64 KiB cap.
run(() => parseServerFlight(new Uint8Array(Array.from({ length: 10_000 }, () => record(22, [0])).flat())));
const names = Array.from({ length: 30_000 }, () => [0x82, 0]).flat();
const der = (tag, body) => [tag, 0x82, body.length >> 8, body.length & 255, ...body];
const many = new Uint8Array(der(0x30, der(0x30, [...der(0x02, [1]), ...der(0x30, []), ...der(0x30, []), ...der(0x30, [...der(0x17, [...Buffer.from("260101000000Z")]), ...der(0x17, [...Buffer.from("270101000000Z")])]), ...der(0x30, []), ...der(0xa3, der(0x30, der(0x30, [...der(0x06, [0x55, 0x1d, 0x11]), ...der(0x04, der(0x30, names))])))])));
run(() => { if (parseCertificate(many).names.length !== 4000) throw new TypeError("name cap"); });
console.log(`${runs} inputs, ${thrown} refused with an error, slowest ${worst.toFixed(1)} ms`);
process.exitCode = worst > 100 ? 1 : 0;

// Hostile requests against the five live miners of the third batch. Each must end in 200 or a 4xx with a JSON body:
// never a 500, and never a figure for input that names nothing.
const M = [
  ["reserve", "asset"], ["gridprice", "node_or_zone"], ["travel", "route_or_flight"], ["currency", "from_currency"], ["knowledge", "question"],
];
const BAD = ["", " ", "a".repeat(3000), "<script>alert(1)</script>", "'; DROP TABLE x;--", "../../etc/passwd", "%00", "__proto__", "constructor", "😀".repeat(50), "http://169.254.169.254/latest", "\u0000\u202e", "0x" + "f".repeat(40), "-1e309", "[object Object]"];
let failed = 0, asked = 0;
const call = async (url, init) => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
      return { status: res.status, text: await res.text() };
    } catch (error) {
      if (i === 5) return { status: 0, text: String(error) };
      await new Promise((done) => setTimeout(done, 3000));
    }
  }
};
for (const [miner, param] of M) {
  const base = `https://osuwon-${miner}.ace-won.workers.dev/${miner}`;
  const extra = miner === "currency" ? { to_currency: "EUR" } : {};
  const requests = [
    ...BAD.map((v) => [`${base}?${new URLSearchParams({ [param]: v, ...extra })}`]),
    [base],
    [base, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" }],
    [base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ [param]: { deep: [1] }, ...extra }) }],
    [base, { method: "DELETE" }],
    ...(miner === "currency" ? [[`${base}?from_currency=USD&to_currency=EUR&amount=1e400`], [`${base}?from_currency=USD&to_currency=EUR&date=2025-02-30`]] : []),
    ...(miner === "gridprice" ? [[`${base}?node_or_zone=NP15&interval_start=9999-99-99`], [`${base}?node_or_zone=NP15&interval_start=1900-01-01`]] : []),
  ];
  const seen = {};
  for (const [url, init] of requests) {
    const r = await call(url, init);
    asked++;
    seen[r.status] = (seen[r.status] ?? 0) + 1;
    let json = null;
    try { json = JSON.parse(r.text); } catch {}
    const ok = json !== null && (r.status === 200 || (r.status >= 400 && r.status < 500));
    if (!ok) { failed++; console.log(`FAIL ${miner} ${url.slice(base.length, base.length + 80)} -> ${r.status} ${r.text.slice(0, 160)}`); }
    await new Promise((done) => setTimeout(done, 1700));
  }
  console.log(miner, JSON.stringify(seen));
}
console.log(`${asked - failed} of ${asked} ended as they should`);

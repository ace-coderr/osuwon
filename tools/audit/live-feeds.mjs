// Hostile requests against the live osuwon-threat and osuwon-url. Every one must end in the expected status with a JSON body.
const J = { "content-type": "application/json" };
const call = async (url, init) => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
      return { status: res.status, text: await res.text() };
    } catch (error) {
      if (i === 4) return { status: 0, text: String(error) };
      await new Promise((done) => setTimeout(done, 3000));
    }
  }
};
const T = "https://osuwon-threat.ace-won.workers.dev";
const U = "https://osuwon-url.ace-won.workers.dev";
const q = (base, path, field, value) => `${base}${path}?${field}=${encodeURIComponent(value)}`;
const cases = [
  ["threat: no parameter", `${T}/threat`, {}, [400]],
  ["threat: IPv6", q(T, "/threat", "indicator", "2606:4700:4700::1111"), {}, [422]],
  ["threat: named actor", q(T, "/threat", "indicator", "APT29"), {}, [422]],
  ["threat: metadata address", q(T, "/threat", "indicator", "169.254.169.254"), {}, [200]],
  ["threat: internal name", q(T, "/threat", "indicator", "metadata.google.internal"), {}, [200, 422]],
  ["threat: parameter smuggling", q(T, "/threat", "indicator", "example.com&type=TXT#"), {}, [200, 400, 422]],
  ["threat: 5000 characters", q(T, "/threat", "indicator", "a".repeat(5000)), {}, [413, 414, 400, 422]],
  ["threat: script", q(T, "/threat", "indicator", "<script>alert(1)</script>"), {}, [400, 422]],
  ["threat: POST not JSON", `${T}/threat`, { method: "POST", headers: J, body: "{not json" }, [400]],
  ["threat: POST array", `${T}/threat`, { method: "POST", headers: J, body: JSON.stringify({ indicator: ["8.8.8.8"] }) }, [200, 400, 422]],
  ["threat: POST huge body", `${T}/threat`, { method: "POST", headers: J, body: JSON.stringify({ indicator: "a".repeat(200000) }) }, [413]],
  ["threat: DELETE", `${T}/threat`, { method: "DELETE" }, [405]],
  ["threat: unknown path", `${T}/admin`, {}, [404]],
  ["threat: health", `${T}/health`, {}, [200]],
  ["url: no parameter", `${U}/url-scan`, {}, [400]],
  ["url: file scheme", q(U, "/url-scan", "url", "file:///etc/passwd"), {}, [422]],
  ["url: javascript", q(U, "/url-scan", "url", "javascript:alert(1)"), {}, [422]],
  ["url: metadata address", q(U, "/url-scan", "url", "http://169.254.169.254/latest/meta-data/"), {}, [200]],
  ["url: localhost", q(U, "/url-scan", "url", "http://localhost:8080/admin"), {}, [400]],
  ["url: odd host characters", q(U, "/url-scan", "url", "http://a$b(c).example/"), {}, [400]],
  ["url: IPv6", q(U, "/url-scan", "url", "http://[::1]/"), {}, [422]],
  ["url: 6000 characters", q(U, "/url-scan", "url", "http://example.com/" + "a".repeat(6000)), {}, [413, 414, 400]],
  ["url: POST not JSON", `${U}/url-scan`, { method: "POST", headers: J, body: "nope" }, [400]],
  ["url: PUT", `${U}/url-scan`, { method: "PUT" }, [405]],
  ["url: health", `${U}/health`, {}, [200]],
];
let bad = 0;
for (const [name, url, init, ok] of cases) {
  const r = await call(url, init);
  let json = true;
  try { JSON.parse(r.text); } catch { json = false; }
  const pass = ok.includes(r.status) && (json || r.status === 414);
  if (!pass) bad++;
  console.log(`${pass ? "ok  " : "FAIL"} ${r.status} ${name}${pass ? "" : "  " + r.text.slice(0, 160)}`);
  await new Promise((done) => setTimeout(done, 400));
}
console.log(bad ? `${bad} FAILED` : "all expected");
process.exitCode = bad ? 1 : 0;

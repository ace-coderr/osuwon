// Hostile requests against the live osuwon-cert and osuwon-krona. Every one must end in an expected status with a JSON body.
const J = { "content-type": "application/json" };
const C = "https://osuwon-cert.ace-won.workers.dev";
const K = "https://osuwon-krona.ace-won.workers.dev";
const q = (base, path, field, value) => `${base}${path}?${field}=${encodeURIComponent(value)}`;
const host = (name, value, ok) => [`cert: ${name}`, q(C, "/cert", "host", value), {}, ok];
const cases = [
  ["cert: no parameter", `${C}/cert`, {}, [400]],
  host("loopback address", "127.0.0.1", [400]),
  host("metadata address", "169.254.169.254", [400]),
  host("private address", "10.0.0.1", [400]),
  host("decimal address", "2130706433", [400]),
  host("IPv6", "[::1]", [400]),
  host("localhost", "localhost", [400]),
  host("internal name", "metadata.google.internal", [400]),
  host("public name for loopback", "localtest.me", [200, 422]),
  host("other port", "example.com:22", [400]),
  host("user name", "https://user:pw@example.com/", [400]),
  host("file scheme", "file:///etc/passwd", [400]),
  host("header injection", "example.com\r\nHost: evil.example", [400, 200, 422]),
  host("script", "<script>alert(1)</script>", [400]),
  host("5000 characters", "a".repeat(5000), [413, 414, 400]),
  ["cert: POST not JSON", `${C}/cert`, { method: "POST", headers: J, body: "{not json" }, [400]],
  ["cert: POST array", `${C}/cert`, { method: "POST", headers: J, body: JSON.stringify({ host: ["example.com", "example.org"] }) }, [400]],
  ["cert: POST huge body", `${C}/cert`, { method: "POST", headers: J, body: JSON.stringify({ host: "a".repeat(200000) }) }, [413]],
  ["cert: DELETE", `${C}/cert`, { method: "DELETE" }, [405]],
  ["cert: unknown path", `${C}/admin`, {}, [404]],
  ["cert: health", `${C}/health`, {}, [200]],
  ["krona: no parameter", `${K}/krona`, {}, [400]],
  ["krona: another currency", q(K, "/krona", "currency", "EUR"), {}, [400]],
  ["krona: smuggled series", q(K, "/krona", "currency", "SEK/../SEKEURPMI"), {}, [400]],
  ["krona: script", q(K, "/krona", "currency", "<script>"), {}, [400]],
  ["krona: 5000 characters", q(K, "/krona", "currency", "S".repeat(5000)), {}, [413, 414, 400]],
  ["krona: POST not JSON", `${K}/krona`, { method: "POST", headers: J, body: "nope" }, [400]],
  ["krona: POST huge body", `${K}/krona`, { method: "POST", headers: J, body: JSON.stringify({ currency: "S".repeat(200000) }) }, [413]],
  ["krona: PUT", `${K}/krona`, { method: "PUT" }, [405]],
  ["krona: unknown path", `${K}/admin`, {}, [404]],
  ["krona: health", `${K}/health`, {}, [200]],
];
let bad = 0;
for (const [name, url, init, ok] of cases) {
  let status = 0, text = "", cors = null;
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    [status, cors, text] = [res.status, res.headers.get("access-control-allow-origin"), await res.text()];
  } catch (error) {
    text = String(error);
  }
  let json = true;
  try { JSON.parse(text); } catch { json = false; }
  const pass = ok.includes(status) && (status === 414 || (json && cors === "*"));
  if (!pass) bad++;
  console.log(`${pass ? "ok  " : "FAIL"} ${status} ${name}${pass ? "" : "  " + text.slice(0, 160)}`);
  await new Promise((done) => setTimeout(done, 400));
}
console.log(bad ? `${bad} FAILED` : "all expected");
process.exitCode = bad ? 1 : 0;

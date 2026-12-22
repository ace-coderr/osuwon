// Runs the footing Worker on this machine against real public DNS. Usage: node tools/footing/local.mjs "domains=a.com.au,b.com.au&provider=Akamai&duration=7d"
import worker from "../../miners/osuwon-footing/src/index.ts";

const res = await worker.fetch(new Request(`https://local/footing?${process.argv[2]}`), {});
const body = await res.json();
const r = body.result;
if (res.status !== 200) console.log(res.status, body.error);
else if (r.query === "record") console.log(JSON.stringify(r));
else if (r.query === "outage") {
  console.log(r.outage.summary);
  for (const o of r.outage.organisations) {
    console.log(`\n== ${o.domain}: ${o.affected}`);
    for (const s of o.services) console.log(`  ${s.service.padEnd(15)} ${s.relies.padEnd(22)} ${s.exposure.padEnd(10)} ${s.effect.slice(0, 110)}`);
    for (const q of o.open_questions) console.log(`  ? ${q}`);
  }
} else {
  console.log(r.summary);
  for (const o of r.organisations) {
    console.log(`\n== ${o.domain} (${o.state}) ${Object.entries(o.lookups).map(([k, v]) => `${k}:${v}`).join(" ")}  unrecognised ${o.unrecognised_records}`);
    for (const f of o.records) console.log(`  ${f.record_type.padEnd(5)} ${f.provider ?? "?"}  ttl ${f.ttl}  ${f.record_type === "TXT" ? f.record.slice(0, 60) : f.match}${f.via ? ` [via ${f.via.slice(1).join(" > ")}]` : ""}`);
    for (const n of o.notes) console.log(`  note: ${n}`);
  }
  if (r.provider_query) console.log("\n", JSON.stringify({ ...r.provider_query, domains: undefined }));
}
if (res.status === 200) console.log(`\nbytes ${JSON.stringify(body).length}`);

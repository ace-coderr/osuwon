import assert from "node:assert/strict";
import { test } from "node:test";
import { flat, permits, plain, rulesFor } from "./check.mjs";

test("robots rules: our group or *, longest match wins", () => {
  const rules = rulesFor("User-agent: other\nDisallow: /\n\nUser-agent: *\nDisallow: /\nAllow: /api/public/\nDisallow: /*.pdf$\n");
  assert.equal(permits(rules, "/api/public/x"), true);
  assert.equal(permits(rules, "/page"), false);
  assert.equal(permits(rulesFor("User-agent: *\nDisallow:\n"), "/x"), true);
  assert.equal(permits(rulesFor(""), "/x"), true);
});

test("the same words match across quote marks, hyphens, tags and spacing, and different words do not", () => {
  const page = plain("<p>Our multi&#8209;year agreement with <b>Acme</b> , renewed.</p><script>var x='Zulu'</script>");
  assert.ok(flat(page).includes(flat("multi-year agreement with Acme, renewed")));
  assert.ok(!flat(page).includes(flat("Zulu")));
  assert.ok(!flat(page).includes(flat("agreement with Bravo")));
});

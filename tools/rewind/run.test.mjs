import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyOf, CRAWLS, CUTOFF, detect, pick, surt } from "./run.mjs";

test("only a supplier subdomain counts, written plainly or escaped", () => {
  assert.deepEqual(detect('<script src="//staticw2.yotpo.com/x/widget.js"></script>').hosts, ["staticw2.yotpo.com"]);
  assert.deepEqual(detect('{"u":"https:\\/\\/cdn-loyalty.yotpo.com\\/loader.js"}').hosts, ["cdn-loyalty.yotpo.com"]);
  assert.deepEqual(detect('<a href="https://www.yotpo.com/privacy">us</a> we use Yotpo (yotpo.com)'), { hosts: [], linkOnly: true });
  assert.deepEqual(detect("//api.yotpo.com.example.org/x //notyotpo.com/x"), { hosts: [], linkOnly: false });
});

test("the home page, then product pages, then others, five at most", () => {
  const c = (url, ts = "20261101000000") => ({ url, ts });
  const list = [c("https://a.com.au/about"), c("https://a.com.au/products/1"), c("https://a.com.au/products/2"), c("https://a.com.au/", "20261001000000"),
    c("https://a.com.au/", "20261105000000"), c("https://a.com.au/products/3"), c("https://a.com.au/products/4"), c("https://a.com.au/help")];
  assert.deepEqual(pick(list).map((p) => p.url), ["https://a.com.au/", "https://a.com.au/products/1", "https://a.com.au/products/2", "https://a.com.au/products/3", "https://a.com.au/about"]);
  assert.equal(pick(list)[0].ts, "20261105000000");
});

test("index keys, record bodies and the cut-off", () => {
  assert.equal(surt("shop.example.com.au"), "au,com,example,shop");
  assert.equal(bodyOf(Buffer.from("WARC/1.0\r\nA: b\r\n\r\nHTTP/1.1 200\r\nContent-Security-Policy: https://x.yotpo.com\r\n\r\n<html>hi</html>")), "<html>hi</html>");
  assert.equal(CUTOFF, "20261210000000");
  assert.ok(!CRAWLS.includes("CC-MAIN-2026-51"), "a crawl published after the cut-off is never scored");
});

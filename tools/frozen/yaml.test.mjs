// A registered miner.yaml is pinned: the node holds its hash at the file's public address, so no byte of it may change.
// Fix behaviour in code instead. These hashes are the ones the node held on 24 December 2026, but for CVE:
// its file changed on 25 December to the flat /cve/score answer, and this is the hash to give updateMiner.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const REGISTERED = {
  "osuwon-almanac": [7089, "d8595fb8e865b1713c3a2c8255cbd2ddcb0e1b5fef91daaf57ffb08ad7ffe2ab"],
  "osuwon-cert": [6896, "eb97bb73c6bc059744098594e4968300fd7c5c4c55cb8f08f48c73d20914203b"],
  "osuwon-citation": [7118, "865ba88a33226b87ab7a38c7694d515af0652b508a40b5583914b102b3f47927"],
  "osuwon-classify": [6717, "da47c858ff208945ee1b6732c8f7c741c8c55cc2458e8c7f6877d6be152543fe"],
  "osuwon-covenant": [6718, "c886701f946ebe202e04cd4a76eb0f496ab3b4029e9a668251e11c5f428e2ffa"],
  "osuwon-cve": [6665, "3dc47e9609ee10b616bffc1bc2be53eef9d2ff21c3a67cfedf4e8a4612462f1b"],
  "osuwon-extract": [6716, "0947719373539d85c2b7d1171cfaab932dc9181891ffaee45ac2032340e43a35"],
  "osuwon-footing": [7039, "9d3f01531a11e5655c38dcb04d4a83743fc0aaa04167340fec7dc48de91b9270"],
  "osuwon-krona": [6897, "466d691420398ccdda1ef78e2bc984104c63c6fb45464939d250e4d210f4a130"],
  "osuwon-mailguard": [7090, "5886efcf1da5fc1de7ae2759cfc01a45d7bd37548a9c36a0a1926a4c0a11cf5e"],
  "osuwon-registry": [7088, "d189a87f60f4ee014d4e4d69dd1e9dd73f99501b2f0592146e964909ec0804ad"],
  "osuwon-threat": [6719, "9b32598a99a1f9bd2e621d51fe5c0247556026eec3ecdebd3fb145689ef0605f"],
  "osuwon-url": [6720, "b3ac63f2e5f10351d5f7b2ca8c7ef577da3180241390c34f36c84cf6d676ebbd"],
};
// Built on 26 December and handed over for registration that day or the next: not all were on the node when this was
// written, but each is treated as registered from the handover, so no byte may change.
const NOT_REGISTERED_YET = {
  "osuwon-weather": "3c5c8917cd4e22c2d5fe3410c8936499031480e2ed55d6c6fdb25784c409719f",
  // Changed on 27 December, after the rejection: this is the hash to give updateMiner.
  "osuwon-gridprice": "4e1969c62c5398b8615dfea7ff0d7b07dd35a938aef795a074fc4e9660bd2d03",
  "osuwon-travel": "a8818ca44e9de3c3208275f6d83521ffe7d41aa21045a50f9737495ae48c6e4f",
  "osuwon-currency": "8bcbe908fc2ba12486563f03d75a23c9c5e4b89491deb01cab32101eab5a4052",
  "osuwon-knowledge": "fa2d9e2f23460c28b16b8ccee9b9cfe126ae16796f4b88a131bccff869cd0c26",
  "osuwon-sensor": "07eb4eed95a9a7cbf3c391c7c725b068bec162c578202a296e3e41efaec76e32",
  "osuwon-sla": "b46da04d422b490e57dab3b976023dc02680d412c6fb7268af24d982352b53d4",
  "osuwon-tx": "d97b0471ece18c71fea2933ae4cc9093c2173f1add729ca65b7b619575ebb45a",
  "osuwon-balance": "ce2c828d769240df8634f60ef21f832bc374b987faad8cf5ba0bfcbb01a9704e",
  "osuwon-gas": "c768a6d0f412f4f821593159484d4f64d2c543ecd5bf0d5855bccc39b0a08dad",
  "osuwon-hashprice": "465764a299e567f0af607d7f90af329ed4858ca14ad6c9c115d692b2cab39f1b",
  "osuwon-supply": "150f690b1a14a24fea8edd455b78f1cbfd12706d62b825cabbf73804aa9a5e05",
  "osuwon-filings": "1a98457a3d7afed7a46fb430a60751d6a9fad94e3e0dc61ec3fdb74c8b0e2a77",
  "osuwon-forecast": "7d16d37b12f2b852033e8c325bf346bf98bab93105d23ef798cb08d0977ff562",
  "osuwon-screening": "51b62698cff436e91b8e1a022a88dfa1d64280423f8fddaf76ecdd750f581998",
  "osuwon-storm": "a696aaf8c37880801ebf163c406660b791712829a6c5139732ab0207f66ce04a",
  "osuwon-unemployment": "8ce18e5c4f7a58a6f7828c66b4e999faa1607f9a85c587e5168721dcc4d74cab",
  // Built on 1 January 2027 and handed over for registration that day.
  "osuwon-lookalike": "a0f0d8b2be29c8e370d61ccedbf753847044a7db1c0ea0673537a9f26f2663bf",
  "osuwon-payee": "fab6ab1efcc23bebdb99b941823ed0e85cac4ee54e5e8fdf400cdb654b984d54",
};
const miners = new URL("../../miners/", import.meta.url);

for (const [name, [registration, hash]] of Object.entries(REGISTERED)) {
  test(`${name}/miner.yaml is the file registered as ${registration}`, () => {
    const bytes = readFileSync(new URL(`${name}/miner.yaml`, miners));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, "a registered miner.yaml has changed: restore it and change the code instead");
  });
}

for (const [name, hash] of Object.entries(NOT_REGISTERED_YET)) {
  test(`${name}/miner.yaml, not registered yet, is the file handed over`, () => {
    assert.equal(createHash("sha256").update(readFileSync(new URL(`${name}/miner.yaml`, miners))).digest("hex"), hash);
  });
}

test("every miner.yaml here is on the frozen list", () => {
  const found = readdirSync(miners).filter((name) => existsSync(new URL(`${name}/miner.yaml`, miners)));
  assert.deepEqual(found.filter((name) => !(name in REGISTERED) && !(name in NOT_REGISTERED_YET)), []);
});

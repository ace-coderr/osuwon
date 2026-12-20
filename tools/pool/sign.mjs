// EIP-191 (personal_sign) signing with the key read at run time from the wallet file. The key is never printed or logged.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export function addressOf(privateKey) {
  const pub = secp256k1.getPublicKey(hexToBytes(privateKey.replace(/^0x/, "")), false).slice(1);
  const raw = bytesToHex(keccak_256(pub)).slice(-40);
  const hash = bytesToHex(keccak_256(utf8ToBytes(raw)));
  return "0x" + [...raw].map((c, i) => (parseInt(hash[i], 16) >= 8 ? c.toUpperCase() : c)).join("");
}

export function signMessage(privateKey, message) {
  const body = utf8ToBytes(message);
  const digest = keccak_256(new Uint8Array([...utf8ToBytes(`\x19Ethereum Signed Message:\n${body.length}`), ...body]));
  const sig = secp256k1.sign(digest, hexToBytes(privateKey.replace(/^0x/, "")), { prehash: false, format: "recovered" });
  // recovered format is r || s || recovery id (0 or 1)
  return "0x" + bytesToHex(sig.slice(1)) + (sig[0] + 27).toString(16).padStart(2, "0");
}

export function loadWallet(path = join(homedir(), ".telegraph", "wallet.json")) {
  const w = JSON.parse(readFileSync(path, "utf8"));
  return { address: w.address, privateKey: w.privateKey };
}

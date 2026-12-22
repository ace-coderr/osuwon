/**
 * Reads the certificate chain a server actually presents. A Worker's fetch() says only whether it accepted the certificate, so this opens a
 * plain TCP connection, sends a TLS 1.2 ClientHello and reads up to the Certificate message, which TLS 1.2 sends unencrypted. No keys are
 * exchanged and nothing is verified here: the verdict on trust is the platform's.
 */

export interface TlsSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  close(): unknown;
}
export type Connect = (host: string) => TlsSocket | Promise<TlsSocket>;

export class HandshakeError extends Error {}

const MAX_BYTES = 64 * 1024;
/** A real server's first messages arrive in a handful of pieces; a server dribbling bytes is given up on. */
const MAX_PIECES = 200;
/** ECDHE and RSA suites of TLS 1.2, strongest first. */
const SUITES = [0xc02b, 0xc02f, 0xc02c, 0xc030, 0xcca9, 0xcca8, 0xc013, 0xc014, 0x009c, 0x009d, 0x002f, 0x0035];
const SIGNATURES = [0x0403, 0x0503, 0x0603, 0x0807, 0x0804, 0x0805, 0x0806, 0x0401, 0x0501, 0x0601, 0x0203, 0x0201];

const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const u24 = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const vec16 = (bytes: number[]) => [...u16(bytes.length), ...bytes];
const extension = (type: number, body: number[]) => [...u16(type), ...vec16(body)];

export function clientHello(host: string): Uint8Array {
  const name = [...new TextEncoder().encode(host)];
  const random = crypto.getRandomValues(new Uint8Array(32));
  const extensions = [
    ...extension(0x0000, vec16([0, ...vec16(name)])),
    ...extension(0x000a, vec16([0x001d, 0x0017, 0x0018].flatMap(u16))),
    ...extension(0x000b, [1, 0]),
    ...extension(0x000d, vec16(SIGNATURES.flatMap(u16))),
    ...extension(0x0017, []),
    ...extension(0xff01, [0]),
  ];
  const body = [3, 3, ...random, 0, ...vec16(SUITES.flatMap(u16)), 1, 0, ...vec16(extensions)];
  const handshake = [1, ...u24(body.length), ...body];
  return new Uint8Array([22, 3, 1, ...u16(handshake.length), ...handshake]);
}

function join(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

const ALERTS: Record<number, string> = { 40: "handshake_failure", 70: "protocol_version", 80: "internal_error", 112: "unrecognized_name" };

/** Pulls the certificates out of the bytes received so far. Null means more bytes are needed. */
export function parseServerFlight(bytes: Uint8Array): Uint8Array[] | null {
  // Filled in place: joining record by record would copy the same bytes over and over for a server that sends thousands of tiny ones.
  const buffer = new Uint8Array(bytes.length);
  let filled = 0;
  for (let at = 0; at + 5 <= bytes.length; ) {
    const type = bytes[at], length = (bytes[at + 3] << 8) | bytes[at + 4];
    if (type !== 22 && type !== 21) throw new HandshakeError("the server did not answer with TLS");
    if (at + 5 + length > bytes.length) break;
    const record = bytes.subarray(at + 5, at + 5 + length);
    if (type === 21) {
      const code = record[1];
      throw new HandshakeError(code === 70 ? "the server refuses TLS 1.2, and TLS 1.3 encrypts the certificate" : `the server ended the handshake (alert ${ALERTS[code] ?? code})`);
    }
    buffer.set(record, filled);
    filled += record.length;
    at += 5 + length;
  }
  const handshake = buffer.subarray(0, filled);
  for (let at = 0; at + 4 <= handshake.length; ) {
    const type = handshake[at], length = (handshake[at + 1] << 16) | (handshake[at + 2] << 8) | handshake[at + 3];
    if (type === 14) throw new HandshakeError("the server sent no certificate");
    if (at + 4 + length > handshake.length) return null;
    if (type === 11) {
      const list = handshake.subarray(at + 4, at + 4 + length);
      const certs: Uint8Array[] = [];
      for (let i = 3; i + 3 <= list.length && certs.length < 10; ) {
        const size = (list[i] << 16) | (list[i + 1] << 8) | list[i + 2];
        certs.push(list.slice(i + 3, i + 3 + size));
        i += 3 + size;
      }
      if (!certs.length) throw new HandshakeError("the server sent an empty certificate list");
      return certs;
    }
    at += 4 + length;
  }
  return null;
}

/**
 * Starts another attempt beside the silent ones at each of `after` ms; the first answer wins. A failure is final once every attempt
 * started so far has failed, so a quick refusal is never asked about again.
 */
export function hedged<T>(attempt: (startedAt: number) => Promise<T>, after: number[]): Promise<T> {
  return new Promise((resolve, reject) => {
    let started = 0, failed = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => timers.forEach(clearTimeout);
    const run = (at: number) => {
      started++;
      attempt(at).then(
        (value) => (stop(), resolve(value)),
        (error) => ++failed === started && (stop(), reject(error)),
      );
    };
    for (const at of after) timers.push(setTimeout(run, at, at));
    run(0);
  });
}

export async function readServedChain(host: string, connect: Connect, timeoutMs: number): Promise<Uint8Array[]> {
  let socket: TlsSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new HandshakeError("the server did not finish its part of the handshake in time")), timeoutMs)));
  const read = async (): Promise<Uint8Array[]> => {
    socket = await connect(host);
    const writer = socket.writable.getWriter();
    await writer.write(clientHello(host));
    const reader = socket.readable.getReader();
    let got: Uint8Array = new Uint8Array(0);
    for (let piece = 0; piece < MAX_PIECES; piece++) {
      const { done, value } = await reader.read();
      if (done) throw new HandshakeError("the server closed the connection before sending a certificate");
      got = join(got, value);
      if (got.length > MAX_BYTES) throw new HandshakeError("the server's handshake is too long");
      const certs = parseServerFlight(got);
      if (certs) return certs;
    }
    throw new HandshakeError("the server's handshake arrived in too many pieces");
  };
  try {
    return await Promise.race([read(), late]);
  } catch (error) {
    if (error instanceof HandshakeError) throw error;
    throw new HandshakeError("no TCP connection to port 443 could be opened from here (Cloudflare does not let a Worker connect to hosts behind Cloudflare this way)");
  } finally {
    clearTimeout(timer);
    // Not awaited: closing a connection that never answered can itself take seconds.
    Promise.resolve(socket?.close()).catch(() => {});
  }
}

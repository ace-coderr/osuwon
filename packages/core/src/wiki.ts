/**
 * A Wikipedia article as plain text from Wikipedia's own API. Turning a large article page from HTML into text
 * costs more CPU than a request has; this leaves only a string to cut out.
 */
export function wikiApiUrl(link: string): string | null {
  try {
    const url = new URL(link);
    if (url.protocol !== "https:" || url.hostname !== "en.wikipedia.org" || url.port || url.username || url.password || url.search) return null;
    const title = /^\/wiki\/(.+)$/.exec(url.pathname)?.[1];
    if (!title) return null;
    return `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(decodeURIComponent(title))}`;
  } catch {
    return null;
  }
}

/** The JSON string that starts at `from`, read as far as the reply goes (it may be cut off). */
function stringAt(reply: string, from: number): string {
  let end = from;
  while (end < reply.length) {
    end = reply.indexOf('"', end);
    if (end < 0) {
      end = reply.length;
      break;
    }
    let slashes = 0;
    while (reply[end - 1 - slashes] === "\\") slashes++;
    if (slashes % 2 === 0) break;
    end++;
  }
  // A cut can fall inside an escape; drop up to one escape's length until it reads.
  for (let drop = 0; drop <= 6; drop++) {
    try {
      return JSON.parse(`"${reply.slice(from, end - drop)}"`);
    } catch {}
  }
  return "";
}

export function wikiArticle(reply: string): { title: string; text: string } {
  const after = (key: string) => {
    const at = reply.indexOf(`"${key}":"`);
    return at < 0 ? "" : stringAt(reply, at + key.length + 4);
  };
  return { title: after("title"), text: after("extract").trim() };
}

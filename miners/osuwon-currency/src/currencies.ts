// Which currency a word means: an ISO code, a symbol, a name, or a country.

/** What the European Central Bank quotes against the euro, the euro included. */
export const ECB = new Set("EUR AUD BRL CAD CHF CNY CZK DKK GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR".split(" "));

/** Words that stand for one currency. Longest first is how they are tried. */
const WORDS: Record<string, string> = {
  "us dollar": "USD", "american dollar": "USD", "united states dollar": "USD", "australian dollar": "AUD", "canadian dollar": "CAD", "hong kong dollar": "HKD", "new zealand dollar": "NZD", "singapore dollar": "SGD",
  "jamaican dollar": "JMD", "namibian dollar": "NAD", "liberian dollar": "LRD", "bahamian dollar": "BSD", "barbados dollar": "BBD", "fiji dollar": "FJD", "taiwan dollar": "TWD", "new taiwan dollar": "TWD", "trinidad and tobago dollar": "TTD",
  "aussie dollar": "AUD", "kiwi dollar": "NZD", loonie: "CAD", greenback: "USD", buck: "USD", gourde: "HTG", "uk pound": "GBP", "british pounds sterling": "GBP",
  zimbabwe: "ZWG", haiti: "HTG", botswana: "BWP", namibia: "NAD", liberia: "LRD", "sierra leone": "SLE", gambia: "GMD", mali: "XOF", benin: "XOF", togo: "XOF", niger: "XOF", "burkina faso": "XOF", guinea: "GNF", "cape verde": "CVE", mauritius: "MUR", madagascar: "MGA", mozambique: "MZN", malawi: "MWK", somalia: "SOS", sudan: "SDG", "south sudan": "SSP", eritrea: "ERN", djibouti: "DJF", burundi: "BIF", congo: "CDF", gabon: "XAF", chad: "XAF", libya: "LYD",
  lebanon: "LBP", jordan: "JOD", iraq: "IQD", iran: "IRR", oman: "OMR", bahrain: "BHD", yemen: "YER", syria: "SYP", afghanistan: "AFN", kazakhstan: "KZT", uzbekistan: "UZS", georgia: "GEL", armenia: "AMD", azerbaijan: "AZN", belarus: "BYN", serbia: "RSD", albania: "ALL", moldova: "MDL", "north macedonia": "MKD", bosnia: "BAM", myanmar: "MMK", cambodia: "KHR", laos: "LAK", mongolia: "MNT",
  venezuela: "VES", bolivia: "BOB", paraguay: "PYG", ecuador: "USD", panama: "PAB", "costa rica": "CRC", guatemala: "GTQ", honduras: "HNL", nicaragua: "NIO", "dominican republic": "DOP", cuba: "CUP", trinidad: "TTD", barbados: "BBD", bahamas: "BSD",
  // Names that hold another currency's name or country, and more countries. The longest is tried first.
  "papua new guinea": "PGK", kina: "PGK", "equatorial guinea": "XAF", "guinea-bissau": "XOF", "guinea bissau": "XOF", "south sudanese pound": "SSP", "turkmen manat": "TMT", turkmenistan: "TMT", "moldovan leu": "MDL", "american samoa": "USD",
  "democratic republic of the congo": "CDF", "republic of the congo": "XAF", "congo brazzaville": "XAF", "seychelles": "SCR", "seychelles rupee": "SCR", "eastern caribbean dollar": "XCD", "east caribbean": "XCD", "taiwanese dollar": "TWD",
  macau: "MOP", macao: "MOP", pataca: "MOP", suriname: "SRD", guyana: "GYD", comoros: "KMF", "comoros franc": "KMF", samoa: "WST", tala: "WST", tonga: "TOP", paanga: "TOP", maldives: "MVR", rufiyaa: "MVR",
  "uzbek som": "UZS", "kyrgyz som": "KGS", somoni: "TJS", "tajik somoni": "TJS", tajikistan: "TJS", kyrgyzstan: "KGS",
  dollar: "USD", euro: "EUR", "pound sterling": "GBP", "british pound": "GBP", "egyptian pound": "EGP", "lebanese pound": "LBP", "sudanese pound": "SDG", "syrian pound": "SYP", sterling: "GBP", pound: "GBP", quid: "GBP",
  naira: "NGN", cedi: "GHS", "kenyan shilling": "KES", "ugandan shilling": "UGX", "tanzanian shilling": "TZS", "somali shilling": "SOS", shilling: "KES", rand: "ZAR", "cfa franc bceao": "XOF", "west african cfa": "XOF", "central african cfa": "XAF", "cfa franc": "XOF",
  "swiss franc": "CHF", "congolese franc": "CDF", "rwandan franc": "RWF", "guinean franc": "GNF", franc: "CHF", birr: "ETB", dirham: "AED", "moroccan dirham": "MAD", "uae dirham": "AED", "saudi riyal": "SAR", "qatari riyal": "QAR", "omani rial": "OMR", "iranian rial": "IRR", riyal: "SAR",
  "kuwaiti dinar": "KWD", "jordanian dinar": "JOD", "algerian dinar": "DZD", "tunisian dinar": "TND", "iraqi dinar": "IQD", "bahraini dinar": "BHD", "libyan dinar": "LYD", "serbian dinar": "RSD",
  yen: "JPY", yuan: "CNY", renminbi: "CNY", won: "KRW", "indian rupee": "INR", "pakistani rupee": "PKR", "sri lankan rupee": "LKR", "nepalese rupee": "NPR", "nepali rupee": "NPR", "mauritian rupee": "MUR", rupee: "INR", rupiah: "IDR", ringgit: "MYR", baht: "THB", dong: "VND", taka: "BDT", kyat: "MMK", riel: "KHR", kip: "LAK",
  "mexican peso": "MXN", "argentine peso": "ARS", "chilean peso": "CLP", "colombian peso": "COP", "philippine peso": "PHP", "uruguayan peso": "UYU", "dominican peso": "DOP", "cuban peso": "CUP", sol: "PEN", "brazilian real": "BRL", reais: "BRL", real: "BRL", boliviano: "BOB", guarani: "PYG", quetzal: "GTQ",
  "swedish krona": "SEK", "swedish crown": "SEK", "icelandic krona": "ISK", "norwegian krone": "NOK", "norwegian crown": "NOK", "danish krone": "DKK", "danish crown": "DKK", "czech koruna": "CZK", "czech crown": "CZK", krona: "SEK", kronor: "SEK", krone: "NOK", koruna: "CZK", zloty: "PLN", "złoty": "PLN", forint: "HUF", leu: "RON", lei: "RON", lev: "BGN", lira: "TRY", shekel: "ILS", hryvnia: "UAH", ruble: "RUB", rouble: "RUB", tenge: "KZT", lari: "GEL", dram: "AMD", manat: "AZN",
  kwacha: "ZMW", pula: "BWP", metical: "MZN", kwanza: "AOA", dalasi: "GMD", leone: "SLE", ouguiya: "MRU", nakfa: "ERN", ariary: "MGA", lilangeni: "SZL", loti: "LSL",
  // Countries and regions, for the currency they use.
  nigeria: "NGN", ghana: "GHS", kenya: "KES", "south africa": "ZAR", egypt: "EGP", morocco: "MAD", ethiopia: "ETB", tanzania: "TZS", uganda: "UGX", senegal: "XOF", "ivory coast": "XOF", "cote d'ivoire": "XOF", cameroon: "XAF", rwanda: "RWF", zambia: "ZMW", angola: "AOA", algeria: "DZD", tunisia: "TND",
  "united states": "USD", america: "USD", "united kingdom": "GBP", britain: "GBP", england: "GBP", europe: "EUR", germany: "EUR", france: "EUR", italy: "EUR", spain: "EUR", netherlands: "EUR", ireland: "EUR", portugal: "EUR", greece: "EUR", austria: "EUR", belgium: "EUR", finland: "EUR", bulgaria: "EUR", croatia: "EUR",
  switzerland: "CHF", sweden: "SEK", norway: "NOK", denmark: "DKK", iceland: "ISK", poland: "PLN", "czech republic": "CZK", czechia: "CZK", hungary: "HUF", romania: "RON", turkey: "TRY", "türkiye": "TRY", russia: "RUB", ukraine: "UAH", israel: "ILS", "saudi arabia": "SAR", "united arab emirates": "AED", uae: "AED", dubai: "AED", qatar: "QAR", kuwait: "KWD",
  india: "INR", pakistan: "PKR", bangladesh: "BDT", "sri lanka": "LKR", nepal: "NPR", china: "CNY", japan: "JPY", "south korea": "KRW", korea: "KRW", "hong kong": "HKD", taiwan: "TWD", singapore: "SGD", malaysia: "MYR", indonesia: "IDR", thailand: "THB", vietnam: "VND", "viet nam": "VND", philippines: "PHP",
  australia: "AUD", "new zealand": "NZD", canada: "CAD", mexico: "MXN", brazil: "BRL", argentina: "ARS", chile: "CLP", colombia: "COP", peru: "PEN", uruguay: "UYU", jamaica: "JMD",
};
const SYMBOLS: [RegExp, string][] = [[/R\$/, "BRL"], [/HK\$/i, "HKD"], [/A\$|AU\$/i, "AUD"], [/C\$|CA\$/i, "CAD"], [/NZ\$/i, "NZD"], [/S\$|SG\$/i, "SGD"], [/US\$|\$/i, "USD"], [/€/, "EUR"], [/£/, "GBP"], [/¥/, "JPY"], [/₦/, "NGN"], [/₵/, "GHS"], [/₹/, "INR"], [/₩/, "KRW"], [/₱/, "PHP"], [/₽/, "RUB"], [/₺/, "TRY"], [/₫/, "VND"], [/₴/, "UAH"], [/₪/, "ILS"], [/฿/, "THB"], [/zł/i, "PLN"]];
/** Words used for several currencies: which one was taken is said in the answer. */
const SHARED: Record<string, string> = { dollar: "US", pound: "British", franc: "Swiss", shilling: "Kenyan", rupee: "Indian", riyal: "Saudi", dirham: "UAE", krone: "Norwegian", krona: "Swedish" };
const BY_LENGTH = Object.keys(WORDS).sort((a, b) => b.length - a.length);

export interface Meant {
  code: string;
  /** Set when a word several currencies share was read as one of them. */
  assumed?: string;
}

/** The currency a field names, or null. `known` is every code a rate can be found for. */
export function currencyIn(text: string, known: (code: string) => boolean): Meant | { unknown: string } | null {
  const t = text.trim();
  if (!t) return null;
  if (/\bpesos?\b/i.test(t) && !/(mexican|argentine|chilean|colombian|philippine|uruguayan|dominican|cuban) pesos?/i.test(t)) return { unknown: "name which peso: Mexican (MXN), Argentine (ARS), Philippine (PHP) or another" };
  // A code written in capitals, or a field that is nothing but a code.
  const bare = /^[a-z]{3}$/i.test(t) ? t.toUpperCase() : /\b([A-Z]{3})\b/.exec(t)?.[1];
  if (bare && known(bare)) return { code: bare };
  const lower = ` ${t.toLowerCase().replace(/’/g, "'").replace(/[,?!]/g, " ")} `;
  const says = (word: string) => new RegExp(`(?<![a-zà-ž])${word.replace(/[.']/g, "\\$&")}(?:s|es)?(?![a-zà-ž])`).exec(lower);
  // Words that can mean only one currency, the longest first.
  for (const word of BY_LENGTH) if (!SHARED[word] && says(word)) return { code: WORDS[word]! };
  // A name as the platform writes it, such as "Haitian Gourde" or "Belize Dollar".
  const names = new Intl.DisplayNames(["en"], { type: "currency" });
  for (const each of codes) if (known(each) && says(String(names.of(each)).toLowerCase())) return { code: each };
  // "Dollar" or "franc" alone means the best known one; after a word not recognised it means nothing.
  for (const word of Object.keys(SHARED)) {
    const found = says(word);
    if (!found) continue;
    const before = /([a-z.']+)\s*$/.exec(lower.slice(0, found.index))?.[1];
    if (before && !PLAIN.has(before)) return { unknown: `"${t.slice(0, 40)}" is not a currency this reads; give its three-letter code` };
    return { code: WORDS[word]!, assumed: `"${word}" was read as the ${SHARED[word]} one (${WORDS[word]})` };
  }
  for (const [word, code] of Object.entries(ADJECTIVES)) if (says(word)) return { code };
  if (says("cfa")) return { code: "XOF", assumed: '"CFA" was read as the West African franc (XOF); the Central African one (XAF) is pegged at the same rate' };
  for (const [mark, code] of SYMBOLS) if (mark.test(t)) return { code };
  const code = [...lower.matchAll(/(?<![a-z])[a-z]{3}(?![a-z])/g)].map((m) => m[0].toUpperCase()).find(known);
  if (code && /^[a-z]{3}\s|\s[a-z]{3}$/i.test(t)) return { code };
  const gone = /\b(BGN|HRK)\b|\b(bulgarian lev|croatian kuna)\b/i.exec(t);
  if (gone) return { unknown: /bgn|lev/i.test(gone[0]) ? "the Bulgarian lev was replaced by the euro on 1 January 2026" : "the Croatian kuna was replaced by the euro on 1 January 2023" };
  if (/\b(bitcoin|btc|ether|ethereum|crypto|usdt|usdc|gold|silver|xau|xag)\b/i.test(t)) return { unknown: "cryptocurrencies and metals are not currencies a central bank table here gives" };
  return bare ? { unknown: `no rate is published for ${bare}` } : { unknown: `"${t.slice(0, 40)}" is not a currency this reads` };
}
/** Words that may stand before "dollar" or "pound" without saying which. */
const PLAIN = new Set(["us", "u.s.", "american", "the", "a", "an", "in", "into", "to", "of", "from", "one", "some", "my", "convert", "exchange", "how", "many", "much"]);
/** A country's adjective on its own. */
const ADJECTIVES: Record<string, string> = { canadian: "CAD", australian: "AUD", american: "USD", british: "GBP", japanese: "JPY", chinese: "CNY", indian: "INR", swiss: "CHF", swedish: "SEK", norwegian: "NOK", danish: "DKK", polish: "PLN", turkish: "TRY", russian: "RUB", brazilian: "BRL", mexican: "MXN", nigerian: "NGN", ghanaian: "GHS", kenyan: "KES", egyptian: "EGP", korean: "KRW", thai: "THB", vietnamese: "VND", indonesian: "IDR", malaysian: "MYR", israeli: "ILS", ukrainian: "UAH", hungarian: "HUF", czech: "CZK", romanian: "RON" };
const codes = "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KRW KWD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XDR XOF XPF YER ZAR ZMW ZWG".split(" ");

/** An amount as people write it: "1,000", "2.5k", "3 million", "€1 500". Null when it is not one. */
export function amountIn(text: string): number | null {
  let t = text.trim().toLowerCase().replace(/[$€£¥₦₵₹₩₱₽₺₫₴₪฿]|us\$|[a-z]{3}\s(?=\d)|(?<=\d)\s?[a-z]{3}$/g, "").trim();
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  t = t.replace(/(?<=\d)[, _](?=\d{3}(?!\d))/g, "");
  const m = /^(\d+(?:\.\d+)?|\.\d+)\s*(k|thousand|m|mn|million|bn|billion|trillion)?$/.exec(t);
  if (!m) return null;
  const unit = m[2];
  const scale = !unit ? 1 : unit === "k" || unit === "thousand" ? 1e3 : unit.startsWith("m") ? 1e6 : unit.startsWith("b") ? 1e9 : 1e12;
  const n = Number(m[1]) * scale;
  return n >= 0 && n <= 1e15 ? n : null;
}

# osuwon-registry

**Intent:** `CORPORATE_REGISTRY_LOOKUP_GENERAL` (judgment). Request: `company` (name in full, LEI or register number), `jurisdiction` (a name or code; optional
here). Response fields: `legal_name`, `registration_id` (the LEI), `active`, `jurisdiction`, `registered_address`, `incorporated`. No language model, no key.

## Method
- An LEI with correct check digits is read directly. Text shaped like a register number is searched as one. Otherwise GLEIF is searched by legal name and
  over all names, and by the other spelling of the legal form (Ltd/Limited, AG/Aktiengesellschaft, S.A./SA and the like).
- A name must match in full, ignoring case, accents, punctuation and how the legal form is written. A similar name is only listed (`similar_only`).
- A name given without its legal form ("Apple") is also asked for with each form ("Apple Inc", "Apple Ltd", "Apple Aktiengesellschaft" ...). Such records
  are listed first and none is chosen; `ambiguous` when there are several, or when a record literally so named stands beside a live one of them.
- Records GLEIF marks DUPLICATE or ANNULLED are ignored. A branch record does not stand for the company. A live company is preferred to a dissolved
  namesake, which is still listed. Two live companies of one name are not chosen between (`ambiguous`, `found: false`).
- `active` is GLEIF's entity status: ACTIVE true, INACTIVE false, otherwise null.

## Sources and terms (read 2026-12-24)
GLEIF LEI records API: the data is released under CC0 1.0, free to use. 60 requests a minute.

## Limits
- Only organisations holding a Legal Entity Identifier. Not being in GLEIF does not mean a company does not exist.
- An index of identifiers, not the company register: no directors, shareholders or beneficial owners.
- A lapsed record may be out of date; a company in liquidation can still be recorded ACTIVE.

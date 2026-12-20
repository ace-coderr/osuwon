# Licence check for a paid service — 2026-12-20

This is an engineering reading of the published terms, not legal advice.

| Source | Verdict | Quote | Conditions | Link |
|---|---|---|---|---|
| USITC HTS REST | **OK** | "not available for any work of the United States Government" (17 U.S.C. §105) | No terms or SLA found for the `reststop` API itself. The statute covers US copyright. Do not imply USITC endorsement | https://www.law.cornell.edu/uscode/text/17/105 , https://www.usitc.gov/disclaimers.htm |
| GOV.UK Trade Tariff API | **OK** | "exploit the Information commercially and non-commercially" (OGL v3) | Attribute: "Contains public sector information licensed under the Open Government Licence v3.0." Rate limiting applies since September 2026 (number not on the page read) | https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/ , https://docs.trade-tariff.service.gov.uk/ |
| Frankfurter | **OK** | "Yes, including in paid products" | MIT code. Rate-limited, no SLA. Per-provider figures stay under the provider's terms | https://frankfurter.dev/ , https://github.com/lineofflight/frankfurter/blob/main/LICENSE |
| ECB reference rates | **OK, with conditions** | "may make free use of the information" | Cite the ECB; if sold, tell buyers it is free at the ECB site, before payment and on each access; state any modification. The ECB strongly discourages using the rates for transactions | https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html , https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html |
| IMF DataMapper | **NOT OK** (without written permission) | "For any potential commercial reuse of IMF Data" (the page goes on to require permission) | Also bans automated bulk download and LLM training without permission. Ask copyright@imf.org before charging for it | https://www.imf.org/en/about/copyright-and-terms (effective 2024-10-11) |
| World Bank WDI | **OK, check each series** | "for any purpose, including commercial use" (CC BY 4.0) | Credit the World Bank and mark changes. Some series are third-party: the WB API names IMF IFS as the source of `FP.CPI.TOTL.ZG`, so treat CPI inflation as IMF-restricted until confirmed | https://datacatalog.worldbank.org/public-licenses |
| Pint | **OK** | "Redistribution and use in source and binary forms" | BSD-3: keep the notice | https://github.com/hgrecco/pint/blob/master/LICENSE |
| SymPy | **OK** | same BSD grant | BSD-3 | https://github.com/sympy/sympy/blob/master/LICENSE |
| mpmath | **OK** | same BSD grant | BSD-3 | https://github.com/mpmath/mpmath/blob/master/LICENSE |
| SciPy | **OK** | same BSD grant | BSD-3 core; binary wheels bundle other licences, check them if you redistribute wheels | https://github.com/scipy/scipy/blob/main/LICENSE.txt |
| statsmodels | **OK** | same BSD grant | BSD-3 | https://github.com/statsmodels/statsmodels/blob/main/LICENSE.txt |
| scikit-learn | **OK** | "BSD 3-Clause License" | BSD-3 | https://github.com/scikit-learn/scikit-learn/blob/main/COPYING |
| NIST CODATA | **OK for values; NOT OK to republish the database** | "empowers the Secretary of Commerce to secure copyright" | The constants page is Standard Reference Database 121, which the SRD Act can protect. Use individual values (for example through `scipy.constants`); do not copy the table or database wholesale | https://physics.nist.gov/cuu/Constants/ , https://www.nist.gov/open/license |

## Not checked

- Nigeria NBS terms (needed if CPI comes from NBS).
- CBP MPF/HMF publications (US federal; the MPF figures used here came from a freight forwarder's summary).
- Any translation model for Yoruba. Pick one and check its licence first; some popular ones are non-commercial.

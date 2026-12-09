# Existing test baseline

PG-064 About Us, /about. Source 0e97522d60481266ee8dfb5c1b7a150b227e7b01. Runtime work PLANNED ? NOT EXECUTED.

Static search of apps/web/e2e and apps/web/test found no About route, AboutStoryCards or exact title assertions. landing-loader.spec.ts:3,16 checks homepage loader visibility/absence, reduced motion and no replay on services navigation. landing-approach.spec.ts:3,34,95,151 tests chat pinning, visibility and mobile progression. landing-services.spec.ts exercises separate services/gallery behavior. No retained About selections. Default Playwright matches **/*.spec.ts, registers Chromium and can load a regression dotenv and launch a stub upstream plus Next. The proposed isolated config omits dotenv and inherited live configuration.

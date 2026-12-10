# Converyn OWASP ZAP scan report

The 10 December 2026 automated scan recorded **0 high, 6 medium, 7 low, and 4 informational alerts** across the hosts in the export. The Converyn target was the local development instance at `http://localhost:5174`. Production behavior and authenticated role coverage remain unverified.

**Source** — ZAP 2.17.0 HTML export, `2026-12-10-ZAP-Report-.html`. The export also includes Supabase Storage and Microsoft Edge writing-assistance traffic.

## Medium findings

| Alert                          | Evidence and disposition                                                                                                                                                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CSP directive with no fallback | `GET /api/public` on localhost returned `Content-Security-Policy: default-src 'none'`. ZAP identified missing `frame-ancestors` and `form-action`. Verify the response status and content type before deciding whether to add directives. Prioritize any response that renders an HTML document. |
| CSP allows `unsafe-eval`       | The localhost homepage permitted `'unsafe-eval'` in `script-src`. The [CSP builder](../../apps/web/src/lib/content-security-policy.ts) adds it in development only. Verify the header on a production build.                                                                                     |
| CSP allows inline styles       | The localhost homepage permitted `'unsafe-inline'` in `style-src`. The production builder uses a nonce for `style-src` and allows inline style attributes through `style-src-attr`. Verify the deployed policy.                                                                                  |
| HTTP Only Site                 | ZAP observed an HTTP response from the local development port. Verify the live host redirects HTTP to HTTPS and serves HSTS over HTTPS.                                                                                                                                                          |
| Cross-domain misconfiguration  | Supabase returned `Access-Control-Allow-Origin: *` for a publicly addressed service image. Confirm the asset is intended for public access. Assess private storage separately.                                                                                                                   |
| Missing Subresource Integrity  | The service page contained a preload for a Supabase WebP image. Close this instance as an image preload. The evidence does not show an external script or stylesheet.                                                                                                                            |

## Low and informational findings

| Host                    | Low                                                                                             | Informational                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Converyn localhost      | Unix timestamp disclosure in a development React bundle                                         | Suspicious comments in a development bundle and modern web application detection |
| Supabase Storage        | Cookie with `SameSite=None` and missing `X-Content-Type-Options` on the image response          | Loosely scoped cookie                                                            |
| Microsoft Edge services | Missing HSTS, server version disclosure, application error disclosure, and debug error messages | Sensitive information in a URL                                                   |

## Verification priorities

1. Inspect the status, content type, and effective CSP for `/api/public` on a production build in staging. Confirm the route or error handler that supplied the header.
2. Review the live site's HTTPS redirect, HSTS, CSP, and `X-Content-Type-Options` with passive observation. Capture a host-filtered report so the evidence can be compared with this baseline.
3. Verify signed-in API authorization with role and record-access regression tests. This export provides one public API finding and does not establish coverage of protected endpoints.

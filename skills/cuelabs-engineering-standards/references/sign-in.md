# Sign-in

Every CueLABS product signs people in under the same rules, shared with the Cuesoft engineering standard. A product
differs only where the reason is written in the table below. These rules apply to whichever sign-in methods a product
already has; they do not ask any product to change provider.

## The rules

1. **Session length.** Browser access sessions last at most 24 h. A refresh token (mobile apps only) rotates on use and
   has an idle limit and an absolute limit.
2. **Sign-out ends the session on the server**, not only in the browser: a session row, a revoked token id, or a session
   epoch bump. Deactivating a user ends their sessions.
3. **Where the session lives on the web:** only in an HttpOnly cookie. Never `localStorage` or `sessionStorage`, which
   any script on the page can read.
4. **Cookie flags:** HttpOnly; Secure everywhere except local development; SameSite=Lax (Strict where no cross-site
   return is needed); host-only unless a reason is written.
5. **Sign-in codes:** 6 digits from a secure random source; stored hashed; valid for at most 10-15 minutes; single use;
   a new code ends older ones; 5 tries per code, **each try claimed in one statement before the code is compared, and
   never inside a transaction that a wrong code rolls back**; at most 20 wrong guesses a day per account, which a new code
   does not reset; a resend gap of 30-60 seconds.
6. **Rate limits** on code request, code verify, single sign-on start and the single sign-on handoff exchange, per source
   and per account, held in a shared store (not per instance), and failing closed when the store is unavailable.
7. **Return URLs:** an exact allowlist of origins, or a same-site relative path. Google sign-in uses PKCE and a state
   bound to the browser, and refuses an address Google has not verified (`email_verified`).
8. **Signing keys:** each product and each environment has its own signing secret of at least 32 bytes, never shared
   between staging and production. Tokens carry `iss`, `aud` and a required `exp`. Keys that protect stored data are
   separate from the sign-in secret and never derived from it.
9. **Audit log:** one structured log event per sign-in, failed sign-in, code request, sign-out and revocation, named
   `auth.signin.succeeded`, `auth.signin.failed`, `auth.code.requested`, `auth.signout` and `auth.session.revoked` in every
   product, with the user id and source and never a code or token.
10. **Test and bypass modes** are refused at boot in production; in staging they work only for allow-listed test
    addresses. A fixed app-store review code in production is allowed only with a written reason, one named account, an
    audit event per use and a lockout.

## What may differ, and why

A product may differ from a rule only where its `docs/decisions.md` records the difference and the reason. These
differences are expected:

- **Sign-in methods.** Each product keeps the methods its users need (for example Google and Apple for a consumer app,
  email or SMS codes for people without those accounts, Google only for a tool used by teams that already sign in with
  Google). The rules above apply to every method.
- **A fixed app-store review code in production**, under rule 10's conditions, when app-store review needs a working
  sign-in.
- **Token format and lifetime**, when the product's own clients need it (for example a short access token with a
  rotating refresh token for a mobile app), still inside rule 1.

## Tests

Each product carries five conformance tests with these exact names, run in its existing build-and-test job. They are
added with each product's own sign-in change, not as a separate sweep:

- `auth.cookie-flags`: the session cookie is HttpOnly, Secure outside local development, and has SameSite set.
- `auth.token-expiry`: a token without `exp`, or with the wrong `iss` or `aud`, is refused.
- `auth.code-parallel`: 10 parallel wrong guesses spend 10 tries, and a 6th try on one code is refused.
- `auth.signout-revokes`: a token used after sign-out is refused.
- `auth.bypass-off`: boot refuses a test or bypass mode in production.

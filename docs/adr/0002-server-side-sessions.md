# 0002 · Server-side sessions with hashed tokens instead of JWTs

**Status:** Accepted · 2026-12-11

## Context

The requirements ask for "sign out on all devices" (AUTH-02), immediate lock-out when someone is
deactivated (AUTH-08), and a list of a person's devices. A self-contained JWT stays valid until it
expires, which makes all three awkward.

## Decision

On sign-in the API creates a 32-byte random token, stores only its SHA-256 hash in `sessions`, and
sends the raw token in an `httpOnly`, `Secure`, `SameSite=Lax` cookie. Each request looks the hash up.
Changes also need a double-submit CSRF token (NFR-12).

## Consequences

- Revocation is a delete: instant and simple to reason about.
- One extra indexed lookup per request (well under 5 ms on Atlas). The user lookup that follows is needed anyway to check `status`.
- A database leak does not expose usable session tokens.

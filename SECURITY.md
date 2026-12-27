# Security policy

## Report a vulnerability

Do **not** open a public issue. Use GitHub's private vulnerability reporting: **Security → Report a vulnerability** on this repository.

We answer within 3 working days and agree on a disclosure date with you.

## Scope

- The code in this repository and the npm package `@ignitify/sdk`.
- The release process of the package.

The Ignitify platform is out of scope here. Report those problems through the security contact on [ignitify.dev](https://ignitify.dev/security).

## Supported versions

Below `1.0.0`, only the newest version gets security fixes.

## Use the SDK safely

- Run it on a server only. A key in a browser or a mobile app is public.
- Give each application its own key, with only the permissions it needs. Revoke a leaked key at once.
- Verify each callback with `verifyCallback` and the raw body.
- Never put a secret in a payload. Use task secrets.

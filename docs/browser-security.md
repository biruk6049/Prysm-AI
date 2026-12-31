# Browser security policy

`proxy.ts` creates a fresh nonce for each HTML response. Next.js consumes the
request policy during server rendering, and the browser receives the matching
response policy. `app/layout.tsx` applies the nonce to the theme and service
worker scripts. Keep HTML dynamically rendered and out of shared caches.
Fonts, images, JavaScript and CSS can continue to use static asset caching.

`lib/browser-policy.ts` allows the Firebase authentication frame for the
configured project and the Google sign-in services. The popup policy preserves
the sign-in window's connection to its opener. Inline styles support chart
layout and authentication widgets. Production scripts require a nonce or
loading by a trusted script in browsers that support `strict-dynamic`.
Import `z` from `lib/validation.ts` for shared schemas. It configures Zod's
browser validation to skip runtime code generation before creating schemas.

`next.config.mjs` also applies browser permissions, frame restrictions, HTTPS
transport policy, and private cache defaults for API responses. The public
OpenAPI schema keeps its own cache policy. The `sw.js` cache remains limited
to the app mark and manifest.

## Release checks

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, then
`node --test tests/headers.mjs`. The last check launches the production build
on loopback port 3462 and verifies the rendered HTML, cache directives,
authentication redirects and script nonces. CI runs it after the build.

When changing an authentication provider or adding a third-party widget,
exercise the actual browser workflow in a test environment. Check sign-in,
popups, passkey prompts, chart rendering, alerts and settings persistence.
Use the provider's documented origins for any necessary policy changes.
Do not enable production `unsafe-eval` or `unsafe-inline` for scripts.

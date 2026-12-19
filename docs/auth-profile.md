# Authentication and profiles

## Run locally

Use the commands in the root README to install the locked dependencies and start both apps. For account features, set `MONGO_URI` and a high-entropy `JWT_SECRET` in `server/.env`. Keep `JWT_EXPIRES_IN=7d` or use an explicit time unit such as `1h`. The development health endpoint also works without MongoDB.

To generate a local secret, run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` in your terminal and save the result in your ignored `server/.env` file.

## Email setup

1. Create a Brevo account and enable transactional email. The free plan includes up to 300 sends per day. [Brevo plans](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans)
2. In Brevo, open **Settings → Senders, Domains, IPs → Domains** and authenticate your sending domain with the DNS records Brevo provides. Open **Senders**, add a sender such as `accounts@your-domain.example`, and follow any verification prompts. [Domain authentication](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC) · [Create a sender](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)
3. In **Settings → SMTP & API → API Keys & MCP**, generate an API key with restricted access and **Transactional email → Read/write** permission. Copy the key when it is displayed. [Create an API key](https://help.brevo.com/hc/en-us/articles/209467485-Create-and-manage-your-API-keys) · [API key permissions](https://help.brevo.com/hc/en-us/articles/40158285046930-About-API-key-permissions)
4. In Render, open the backend web service’s **Environment** page. Set `BREVO_API_KEY` to the API key, `EMAIL_FROM` to the verified sender address, and `CLIENT_URL` to the public frontend origin, such as `https://your-threadline-site.onrender.com`. Use the same names in `server/.env` for local testing, with `CLIENT_URL=http://localhost:5173`. The backend uses Brevo over HTTPS on port 443. [Brevo transactional API](https://developers.brevo.com/docs/send-a-transactional-email) · [Render outbound connections](https://render.com/docs/outbound-connections)
5. Configure `TRUST_PROXY_HOPS` to match the trusted ingress path on your backend, starting with `0` for a direct local connection. Validate that different clients get separate rate limit buckets after deploying behind a proxy. On the frontend host, ensure `/verify-email` and `/reset-password` fall back to `index.html` for direct visits. [Express proxy configuration](https://expressjs.com/guide/behind-proxies/)

After deploying, register with a real mailbox, confirm the verification link, and request a password reset. Brevo’s transactional logs report deliveries and rejects. Threadline acknowledges requests before Brevo responds, so a request accepted by Threadline does not confirm delivery.

## Account security

New accounts receive a verification link and can log in after confirming it. Registration returns a message rather than a session. Existing accounts keep their current login access and profile data. An existing account without a verified address can verify it from the signed-in profile settings before using password recovery. Public resend requests apply to pending registrations.

Reset links expire after 15 minutes, and verification links expire after 24 hours. MongoDB stores a SHA-256 hash and expiry for each link. Confirming a link consumes it in the same update that changes the account. A resend replaces the old link after a one-minute cooldown. Auth endpoints have per-IP limits and return generic email request responses.

Changing a password requires the current password, new password, and confirmation. Password changes and resets increment the account’s session version and clear any outstanding reset link. The API checks that version on each authenticated request.

## Contracts for teammates

- The `User` model uses MongoDB ObjectIds and unique indexes on normalized usernames and emails. The username is the lowercase profile handle. Public links use `/user/:username`.
- Import `requireAuth` and `optionalAuth` from `server/middleware/auth.js`. Both expose the same User document as `req.user`, with the ObjectId at `req.user._id` and its string representation at `req.user.id`. Express 5 forwards rejected middleware promises to the error handler.
- The AI branch's preliminary middleware already accepts the `sub` claim and exposes both ID aliases. During integration, keep the middleware from this branch and issue Member 1 tokens. Fixtures that previously signed only `id`, `_id`, or `userId` must sign a real User ObjectId in `sub` and provide an expiry. The `AppError` constructor matches the AI branch.
- Public users carry `_id`, `username`, `avatarUrl`, `bio`, and `createdAt`. Only authentication responses and the signed-in profile update include email. The standalone OpenAPI document is ready for the merged Swagger spec.
- Frontend routes use the existing Router and Query provider. Add screens under the `AppLayout` route in `client/src/App.jsx`, and wrap routes that require an account in `ProtectedRoute`. Use `useAuth` and the shared Axios instance. Mark a TanStack query with `meta: { public: true }` only when its data is independent of the signed-in account. Other queries and mutation entries are cleared when the account changes or ends.

## Profile activity

`GET /api/users/:username/posts` and `GET /api/users/:username/comments` return `{ available, items, nextCursor }`. Send the previous `nextCursor` with the same username and tab to get the next page. The order is descending by `createdAt` and then `_id`. The default limit is 20 and the maximum is 50.

The adapter reads the agreed `posts` and `comments` collections directly. It requires ObjectId `authorId` on both, `communityId` on posts and `postId` on comments. It returns active documents with a BSON Date `createdAt`, and comments require an active parent post with the planned relationships. It projects public activity fields. An absent or empty collection yields an empty list when there is no incompatible activity data. Collections containing only preliminary documents without the agreed relationships yield `available: false`.

The AI branch's preliminary `Post` model has no `authorId` or `communityId`. Once the post and comment branches are combined, use the owners' final models and preserve the relationships and status contract above. The profile adapter will then read the real records. If activity grows, coordinate compound indexes on `authorId, status, createdAt, _id` with the collection owners. Profile entries render as text until the post-detail UI is integrated.

## Session storage

The browser stores the Bearer token in `sessionStorage`, so the session survives a refresh in that tab. The Axios interceptor attaches it only to the configured API origin. A 401 on a request made with the current token clears the session. Public authentication requests omit it. A temporary connection failure during restoration offers a retry. Logout clears the browser's copy. Password changes and resets revoke the account's JWTs on the next authenticated request.

## Tests

From `server`, run `npm run lint` and `npm test`. The regular suite uses Supertest, with model spies for focused tests. A separate integration suite exercises real writes, unique indexes, profile access and activity.

For the real MongoDB suite, run a disposable local MongoDB instance, then run these commands from `server` in PowerShell. Set the port to your disposable instance's port.

```powershell
$env:AUTH_TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/'
npm.cmd test
Remove-Item Env:AUTH_TEST_MONGO_URI
```

The suites accept a loopback URI with no database in its path. They create randomly named databases and drop only those databases after the run. Email is captured in tests without contacting Brevo. Use `npm run lint` and `npm run build` from `client`.

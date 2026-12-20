# Authentication and profiles

## Run locally

Use the commands in the root README to install the locked dependencies and start both apps. For account features, set `MONGO_URI` and a high-entropy `JWT_SECRET` in `server/.env`. Keep `JWT_EXPIRES_IN=7d` or use an explicit time unit such as `1h`. The development health endpoint also works without MongoDB.

To generate a local secret, run `node -p "require('node:crypto').randomBytes(32).toString('hex')"` in your terminal and save the result in your ignored `server/.env` file.

## Email setup

1. In Google Cloud, enable the Gmail API. In Google Auth Platform, configure the consent screen, add only the `https://www.googleapis.com/auth/gmail.send` scope, and add the sending Gmail account as a test user if your app is External and in Testing. [Gmail API setup](https://developers.google.com/workspace/gmail/api/quickstart/nodejs) · [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
2. Create a **Web application** OAuth client and add `https://developers.google.com/oauthplayground` as an authorized redirect URI. Open Google's OAuth 2.0 Playground, select **Use your own OAuth credentials** in Settings, enter that client ID and secret, and leave access type set to **Offline**. [OAuth 2.0 Playground](https://developers.google.com/oauthplayground)
3. In the Playground's first step, enter only `https://www.googleapis.com/auth/gmail.send` and authorize it as the sending Gmail account. In step two, exchange the authorization code for tokens and copy the refresh token. The Google library uses it to refresh access tokens automatically. An External app in Testing gets a refresh token that expires after seven days for this scope, so generate a fresh token before the demo if needed. [Google OAuth token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)
4. Set these variables in `server/.env` for local testing or in the backend service's variables on Railway. Railway's Free plan supports the HTTPS requests used by the Gmail API. [Railway outbound networking](https://docs.railway.com/networking/outbound-networking)

| Variable | Value |
| --- | --- |
| `GMAIL_CLIENT_ID` | OAuth web application client ID |
| `GMAIL_CLIENT_SECRET` | Secret for the same OAuth client |
| `GMAIL_REFRESH_TOKEN` | Offline refresh token issued to that client for the sending account |
| `EMAIL_FROM` | Gmail address of the sending account, or its configured Gmail send-as alias |
| `CLIENT_URL` | Frontend origin used for account links, such as `http://localhost:5173` locally or your public frontend origin on Railway |

Configure `TRUST_PROXY_HOPS` to match the trusted ingress path on your backend, starting with `0` for a direct local connection. Validate that different clients get separate rate limit buckets after deploying behind a proxy. On the frontend host, ensure `/verify-email` and `/reset-password` fall back to `index.html` for direct visits. [Express proxy configuration](https://expressjs.com/guide/behind-proxies/)

### Test actual delivery

From `server`, run this command with a recipient you can check.

```powershell
node scripts/verify-email-delivery.js recipient@example.com
```

When Gmail accepts the message, check the inbox or spam folder. To check the full account flow, register with a real mailbox, follow the verification link, then request a password reset. Threadline acknowledges requests before Gmail responds.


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

The suites accept a loopback URI with no database in its path. They create randomly named databases and drop only those databases after the run. Account tests capture email in memory, and the email service tests mock the Gmail client. Use `npm run lint` and `npm run build` from `client`.

# AI post summaries

## Endpoint

`POST /api/posts/:id/summary` requires a bearer token and returns:

```json
{
  "summary": { "text": "- Key point", "generatedAt": "2026-12-17T12:00:00.000Z" },
  "cached": false
}
```

The first successful request sends the post title and body to the configured Anthropic provider. The service truncates oversized input, treats post text as untrusted data, stores the result in `Post.summary`, and deduplicates concurrent requests for the same post. Later requests return the stored summary with `cached: true`.

## Invalidation and ownership

When Member 4's post update or delete/remove endpoint changes a post, it calls `clearPostSummary(postId)` from `server/services/postSummary.service.js`. The generation write is also conditional on the post remaining active with the same title and body, so an edit, removal, deletion, or explicit invalidation cannot be followed by a stale in-flight write. This branch intentionally resolves the `Post` model registered by Member 4 and does not duplicate his model.

## Limits and errors

Requests are limited per authenticated user by `AI_RATE_LIMIT_MAX` within `AI_RATE_LIMIT_WINDOW_MS` (defaults: 10 requests per 15 minutes). The API returns stable error codes for unavailable configuration (`AI_UNAVAILABLE`), provider failures (`AI_PROVIDER_ERROR`), timeouts (`AI_TIMEOUT`), empty posts (`EMPTY_POST`), and missing/removed posts.

## Real-provider verification

With a local environment variable set, run `node server/scripts/verify-anthropic.js` from `server/`. The script uses `ANTHROPIC_API_KEY` (or `AI_API_KEY`) without printing or storing it; no key is committed to the repository. The automated Jest suite uses a mocked provider for deterministic regression coverage, while this script exercises the production Anthropic client.

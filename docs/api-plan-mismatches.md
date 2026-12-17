# API documentation ownership and integration notes

The consolidated `docs/openapi.yaml` and `docs/postman_collection.json` are coordinated with Member 5, who owns the team-wide Swagger/Postman documentation pass. This PR contributes the AI summary contract, ERD refresh, and the missing current-team route coverage without changing the ownership boundary. They include authentication, profiles, communities, posts/feed, comments, voting, search, and AI summary routes.

## Ownership boundary

- Member 4 owns the `Post` model and real post/feed endpoints. This PR uses that model and does not redefine it.
- Member 5 owns the consolidated Swagger/Postman documentation and endpoint coordination.
- Member 6 owns the AI summary endpoint, cache invalidation integration, summary UI, AI-specific tests, and the ERD update; the AI contract and route additions here are coordinated inputs to Member 5's consolidated documentation.
- The profile activity implementation, Markdown rendering, feed/community/search pages, comments, voting, and their existing tests remain from the latest team branch.

## AI integration contract

`POST /api/posts/:id/summary` requires authentication. Successful summaries are cached in `Post.summary`; concurrent requests for one post are deduplicated. Member 4's successful post update and delete/remove paths call `clearPostSummary(id)`, and the generation write is conditional on the post still being active with unchanged content. The single-post endpoint returns `summary`; feed and community list queries may continue to omit it for payload size.

## Environment compatibility

The service preserves the team's `ANTHROPIC_API_KEY` variable and also accepts `AI_API_KEY`. `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_RATE_LIMIT_MAX`, and `AI_RATE_LIMIT_WINDOW_MS` are documented in `server/.env.example`.

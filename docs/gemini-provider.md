# Gemini provider configuration

The AI summary service uses the Google Gemini Developer API through the server-side REST `generateContent` endpoint:

- API reference: https://ai.google.dev/api/generate-content
- Model catalog: https://aistudio.google.com/docs/models
- Pricing and free-tier details: https://aistudio.google.com/docs/pricing

The default model is `gemini-3.5-flash-lite`, which the official pricing page lists with free input and output tokens for the Free tier at the time this integration was updated. Google’s quotas, model availability, and terms can change, so production operators should verify current limits in Google AI Studio.

Configure the key only in the backend environment:

```env
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

The browser never receives this key. The backend sends the post text to Gemini and stores only the generated summary in `Post.summary`. The key must not be committed to GitHub.

# Astrologer V2

A web chat with a warm, mystical astrologer. Enter your name and birth date, see your sun sign, and ask for a daily or
weekly horoscope, love compatibility with another sign, a personality reading, or anything else, with follow-ups.
Your profile and chat are kept only in this browser.

## Run it

```sh
npm install
npm run dev        # server on :3000, web app on http://localhost:5173
```

Production: `npm run build` then `npm start` (serves the built app and the API on `PORT`, default 3000).

## How replies are made

The server (`server/`) runs the published Intent Hub intent **`astrologer-reply@v1`** (pinned in
`conduit/intents/astrologer-reply.json`, model `openai/gpt-6-luna`) through the conduit runtime, with one shared client
per server process. The sun sign is worked out by the app (`src/shared/zodiac.ts`), not by the model; only the last 20
messages are sent with each request.

- Model key: on this computer the OpenAI key saved in Intent Workspace is used; to run elsewhere, set `OPENAI_API_KEY` in
  `.env` (see `.env.example`).
- Runtime binary: on this computer it is found in the machine cache; on another machine set `CONDUIT_RUNTIME` to the
  binary's path until runtime binaries are published through `conduit/runtime.lock`.

## Tests

```sh
npm test             # zodiac boundaries, chat endpoint, storage
npm run test:intent  # scripted runs of astrologer-reply (no model, no cost)
```

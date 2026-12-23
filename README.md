# CreateFlow AI

CreateFlow AI is a cinematic creative workspace for sending natural-language image and video requests to the fal Agent SDK. The React interface streams real Agent response snapshots and displays media artifacts only when the Agent returns actual media URLs. It does not fabricate completed generations.

## Architecture

- **Frontend:** React, TypeScript, Tailwind CSS, and Vite. Conversation state is held in React state and is not persisted across reloads.
- **Backend:** Express exposes the API, validates input, uploads optional reference files through fal storage, and forwards requests to `@fal-ai/client`.
- **Agent:** The server uses the documented fal Agent methods (`agent.stream`, `agent.responses.stream`, and `agent.responses.answer`). The API key remains on the server.
- **Transport:** Agent updates are sent to the browser as Server-Sent Events (SSE). The Vite development server proxies `/api` to Express.

## Requirements

- Node.js 22.22 or later, matching the fal Agent SDK quickstart.
- npm.
- A fal API key with Agent access and available credits for generation.

## Setup

Install dependencies:

```sh
npm install
```

Create `.env` in the project root (or copy `.env.example`) and set:

```dotenv
FAL_KEY=your_fal_api_key
FRONTEND_ORIGIN=http://localhost:5173
PORT=5000
```

`FAL_KEY` is required when the backend starts. It is read only by the backend and must never be added to a `VITE_` variable or sent to the browser. `.env` is ignored by Git.

## Run locally

Start the backend in one terminal:

```sh
npm run dev:server
```

Start the frontend in another terminal:

```sh
npm run dev
```

Open the Vite URL printed in the frontend terminal (normally `http://localhost:5173`). To use a different frontend origin, set `FRONTEND_ORIGIN` to that exact origin in `.env`.

## API

All routes are served by the Express backend on port `5000` by default.

### `GET /api/health`

Returns `{ "status": "ok" }`. This checks that the HTTP server is available; it does not make a fal API request.

### `POST /api/agent/chat`

Starts an Agent response and streams `text/event-stream` events.

JSON body:

```json
{
  "prompt": "A cinematic still of a glass perfume bottle",
  "mode": "image",
  "aspectRatio": "16:9",
  "conversationId": "optional-fal-conversation-id",
  "idempotencyKey": "unique-key-for-this-submission"
}
```

The browser sends `multipart/form-data` with the same fields and a `reference` file when an image or video is attached. References are uploaded to fal storage with a one-day lifecycle before being included in the Agent input.

SSE events:

- `accepted` provides the fal response and conversation identifiers.
- `snapshot` contains the current Agent status, phase, text, operations, pending questions/approvals, and actual media artifacts.
- `error` reports a sanitized service error.
- `done` marks the end of the stream.

### `GET /api/agent/responses/:responseId/stream`

Reconnects to and streams the current snapshots for an existing Agent response.

### `POST /api/agent/responses/:responseId/answer`

Submits an Agent clarification answer or approval, then streams the updated response.

```json
{
  "inputRequestId": "fal-input-request-id",
  "answer": {
    "kind": "approval",
    "decision": "approve"
  },
  "idempotencyKey": "unique-key-for-this-answer"
}
```

Clarification answers use `kind: "answers"` and provide `question_id`, `selected_option_ids`, and optional `text` for each answer.

## Testing and checks

Run the mock-backed server route tests:

```sh
npm run test:server
```

Run lint and production build checks:

```sh
npm run lint
npm run build
```

To try image or video generation, start both servers, enter a creative prompt, choose Image or Video and an aspect ratio, then submit. This sends a real request to fal and may consume credits. No live generation request is made by the automated tests.

## Implemented and planned

**Implemented:** secure server-side key loading, Express health endpoint, restricted CORS, input validation, reference uploads, Agent streaming, reconnecting to a response, clarification and approval submission, progress/error UI, and rendering/downloading actual returned media URLs.

**Not implemented:** account authentication, database or durable conversation history, background job persistence, media hosting by this application, and billing controls. Frontend conversations are held only in memory. A real Agent request and generated-media display require a valid fal key and have not been verified by the mock-backed tests.

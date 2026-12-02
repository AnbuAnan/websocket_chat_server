# WebSocket Chat Server — Node.js

> Lightweight real-time chat backend on **raw WebSockets** (`ws`) + Express — global room, private 1-to-1 rooms, typing indicators and live presence. No Socket.IO, no database.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![WebSocket](https://img.shields.io/badge/ws-8.x-4B32C3)

Backend for the Flutter client **[chatApp_websocket](https://github.com/AnbuAnan/chatApp_websocket)**.
Full protocol and module reference: **[DOCUMENTATION.md](DOCUMENTATION.md)**.

## Features

- **Global chat** — every user auto-joins one shared room
- **Private chat** — deterministic room ID per user pair, so both sides land in the same room
- **Typing indicators** for global and private conversations
- **Presence** — online-user list broadcast on every join / leave
- **In-memory user & room store** with clean-up on disconnect
- **Health check** — `GET /` returns `{ "status": "ok" }`

## Message protocol

Every frame is JSON: `{ "type": "<event>", "payload": { ... } }`

| Client → server | Payload | Effect |
|---|---|---|
| `join-global` | `{ username }` | Register name, join global room, broadcast online users |
| `send-global-message` | `{ text }` | Broadcast to the global room |
| `typing-global` | `{}` | Typing indicator to the global room |
| `get-online-users` | `{}` | Return current users to the caller |
| `join-private` | `{ targetClientId }` | Create / join the private room for the pair |
| `send-private-message` | `{ to, text }` | Deliver to the private room |
| `typing-private` | `{ to }` | Typing indicator to one user |

| Server → client | Meaning |
|---|---|
| `online-users` | Current presence list |
| `receive-global-message` | New message in the global room |
| `receive-private-message` | New message in a private room |

## Project structure

```
src/
├── index.js               # entry — loads env, starts HTTP + WS server
├── config/server.js       # Express app, CORS, health check, WebSocketServer
├── socket/
│   ├── socketHandler.js   # event routing, broadcast helpers, disconnect handling
│   └── userStore.js       # users, rooms, client IDs, private room IDs
└── utils/roomHelper.js
```

## Run locally

```bash
git clone https://github.com/AnbuAnan/websocket_chat_server.git
cd websocket_chat_server
npm install
npm run dev        # nodemon
# or
npm start          # ws://localhost:3000
```

Configuration (`.env`):

| Variable | Default |
|---|---|
| `PORT` | `3000` |
| `NODE_ENV` | `development` |

## Next steps

- Persist messages (MongoDB / Redis) and send history on join
- Auth token on the WebSocket handshake
- Heartbeat ping/pong to drop dead connections

## Author

**Anand Gandhi** — Flutter Developer · [GitHub](https://github.com/AnbuAnan) · [LinkedIn](https://linkedin.com/in/anandg2712)

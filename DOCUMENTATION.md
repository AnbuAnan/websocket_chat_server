# ChatApp Backend Documentation

## Overview
A real-time chat server built with Node.js, featuring global chat and private 1-to-1 messaging using **raw WebSocket** communication via the `ws` package.

---

## Tech Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| Node.js | 18+ | Runtime Environment |
| Express | 5.x | HTTP Server Framework |
| ws | 8.x | Raw WebSocket Server |
| dotenv | 16.x | Environment Configuration |

---

## Project Structure

```
chat-server/
├── src/
│   ├── index.js              # App entry point
│   ├── config/
│   │   └── server.js         # HTTP & WebSocket server setup
│   └── socket/
│       ├── socketHandler.js  # WebSocket event handling
│       └── userStore.js      # User & room management
├── .env                      # Environment variables
└── package.json              # Dependencies
```

---

## WebSocket Architecture

### Why Raw WebSocket?

| Feature | Socket.IO | Raw WebSocket (This App) |
|---------|-----------|--------------------------|
| Protocol | Custom with fallbacks | Standard WebSocket |
| Bundle Size | Larger | Minimal (~50KB) |
| Complexity | More features | Simple & lightweight |
| Control | Abstracted | Full control |
| Rooms | Built-in | Manual implementation |
| Reconnection | Built-in | Client handles |

### Message Protocol

All communication follows a custom JSON protocol:

```json
{
  "type": "event-name",
  "payload": { /* event data */ }
}
```

---

## Core Modules

### 1. Server Configuration (`config/server.js`)

Creates HTTP server with WebSocket support.

```javascript
const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

module.exports = { app, server, wss };
```

### 2. User Store (`socket/userStore.js`)

Manages connected users and chat rooms.

#### Data Structures

```javascript
// Connected users: clientId -> user data
const users = new Map();
// users.get("abc123") = {
//   ws: WebSocket,
//   username: "John",
//   clientId: "abc123"
// }

// Chat rooms: roomId -> Set of clientIds
const rooms = new Map();
// rooms.get("global") = Set { "abc123", "xyz789" }
// rooms.get("abc123_xyz789") = Set { "abc123", "xyz789" }
```

#### Functions

| Function | Parameters | Purpose |
|----------|------------|---------|
| `generateClientId()` | - | Create unique 16-char ID |
| `addUser(clientId, ws)` | clientId, WebSocket | Register new connection |
| `removeUser(clientId)` | clientId | Clean up on disconnect |
| `setUsername(clientId, username)` | clientId, name | Set user's display name |
| `getUser(clientId)` | clientId | Get user data |
| `getAllUsers()` | - | Get all connected users |
| `joinRoom(clientId, roomId)` | clientId, roomId | Add user to room |
| `leaveRoom(clientId, roomId)` | clientId, roomId | Remove user from room |
| `leaveAllRooms(clientId)` | clientId | Remove from all rooms |
| `getRoomMembers(roomId)` | roomId | Get clientIds in room |
| `getRoomMemberConnections(roomId)` | roomId | Get WebSockets in room |
| `getPrivateRoomId(id1, id2)` | clientId, clientId | Generate private room ID |

#### Client ID Generation

```javascript
function generateClientId() {
  return Math.random().toString(36).substring(2, 10) +
         Math.random().toString(36).substring(2, 10);
}
// Output: "a1b2c3d4e5f6g7h8"
```

#### Private Room ID

```javascript
function getPrivateRoomId(clientId1, clientId2) {
  return [clientId1, clientId2].sort().join("_");
}
// "john123" + "jane456" = "jane456_john123" (alphabetically sorted)
// Ensures same room ID regardless of who initiates
```

### 3. Socket Handler (`socket/socketHandler.js`)

Handles all WebSocket events and message routing.

#### Helper Functions

```javascript
// Send message to specific client
function sendMessage(ws, type, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

// Broadcast to all connected clients
function broadcast(wss, type, payload) {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      sendMessage(client, type, payload);
    }
  });
}

// Broadcast to all in room except sender
function broadcastToRoom(roomId, type, payload, excludeClientId) {
  const connections = getRoomMemberConnections(roomId);
  connections.forEach(({ ws, clientId }) => {
    if (clientId !== excludeClientId) {
      sendMessage(ws, type, payload);
    }
  });
}

// Emit to all in room including sender
function emitToRoom(roomId, type, payload) {
  const connections = getRoomMemberConnections(roomId);
  connections.forEach(({ ws }) => {
    sendMessage(ws, type, payload);
  });
}
```

#### Broadcast Online Users

```javascript
function broadcastOnlineUsers(wss) {
  const users = getAllUsers();
  const onlineUsers = users.map(({ username, clientId }) => ({
    username,
    clientId,
  }));
  broadcast(wss, "online-users", onlineUsers);
}
```

---

## Event Handlers

### Connection Event

```javascript
wss.on("connection", (ws) => {
  const clientId = generateClientId();
  addUser(clientId, ws);

  // Send client their unique ID
  sendMessage(ws, "connected", { clientId });

  ws.on("message", (raw) => { /* handle events */ });
  ws.on("close", () => { /* cleanup */ });
});
```

### Message Events

| Event Type | Payload | Action |
|------------|---------|--------|
| `join-global` | `{username}` | Set username, join global room, broadcast users |
| `send-global-message` | `{text}` | Create message, broadcast to global room |
| `typing-global` | `{}` | Broadcast typing indicator |
| `get-online-users` | `{}` | Send online users list to requester |
| `join-private` | `{targetClientId}` | Create/join private room |
| `send-private-message` | `{to, text}` | Send message to private room |
| `typing-private` | `{to}` | Send typing indicator to target |

### Event Implementations

#### Join Global
```javascript
case "join-global": {
  setUsername(clientId, payload.username);
  joinRoom(clientId, "global");
  broadcastOnlineUsers(wss);
  break;
}
```

#### Send Global Message
```javascript
case "send-global-message": {
  const user = getUser(clientId);
  const messageData = {
    sender: user.username,
    text: payload.text,
    time: new Date().toISOString(),
  };
  emitToRoom("global", "receive-global-message", messageData);
  break;
}
```

#### Global Typing
```javascript
case "typing-global": {
  const user = getUser(clientId);
  broadcastToRoom("global", "typing-global",
    { username: user.username }, clientId);
  break;
}
```

#### Join Private
```javascript
case "join-private": {
  const roomId = getPrivateRoomId(clientId, payload.targetClientId);
  joinRoom(clientId, roomId);
  joinRoom(payload.targetClientId, roomId);
  break;
}
```

#### Send Private Message
```javascript
case "send-private-message": {
  const user = getUser(clientId);
  const roomId = getPrivateRoomId(clientId, payload.to);
  const messageData = {
    sender: user.username,
    text: payload.text,
    time: new Date().toISOString(),
    from: clientId,
  };
  emitToRoom(roomId, "receive-private-message", messageData);
  break;
}
```

#### Private Typing
```javascript
case "typing-private": {
  const user = getUser(clientId);
  const targetUser = getUser(payload.to);
  if (targetUser && targetUser.ws.readyState === WebSocket.OPEN) {
    sendMessage(targetUser.ws, "typing-private", {
      from: clientId,
      username: user.username,
    });
  }
  break;
}
```

### Disconnect Handler

```javascript
ws.on("close", () => {
  console.log(`Client disconnected: ${clientId}`);
  leaveAllRooms(clientId);
  removeUser(clientId);
  broadcastOnlineUsers(wss);
});
```

---

## Message Flow Diagrams

### Global Message Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    GLOBAL MESSAGE FLOW                           │
└─────────────────────────────────────────────────────────────────┘

  JOHN                        SERVER                         JANE
  ────                        ──────                         ────
    │                            │                             │
    │  {type: "send-global-      │                             │
    │   message",                │                             │
    │   payload: {text: "Hi"}}   │                             │
    │ ───────────────────────────>                             │
    │                            │                             │
    │           ┌────────────────┴────────────────┐            │
    │           │ 1. Get sender's username        │            │
    │           │ 2. Create message object:       │            │
    │           │    {sender: "John",             │            │
    │           │     text: "Hi",                 │            │
    │           │     time: "2024-..."}           │            │
    │           │ 3. emitToRoom("global", ...)    │            │
    │           └────────────────┬────────────────┘            │
    │                            │                             │
    │  {type: "receive-global-   │   {type: "receive-global-   │
    │   message", payload: {...}}│    message", payload: {...}}│
    │ <───────────────────────────                             │
    │                            │ ────────────────────────────>
    │                            │                             │
```

### Private Message Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRIVATE MESSAGE FLOW                          │
└─────────────────────────────────────────────────────────────────┘

  JOHN (abc123)               SERVER                  JANE (xyz789)
  ─────────────               ──────                  ─────────────
       │                         │                          │
       │  {type: "join-private", │                          │
       │   payload:              │                          │
       │   {targetClientId:      │                          │
       │    "xyz789"}}           │                          │
       │ ────────────────────────>                          │
       │                         │                          │
       │        ┌────────────────┴────────────────┐         │
       │        │ roomId = "abc123_xyz789"        │         │
       │        │ joinRoom("abc123", roomId)      │         │
       │        │ joinRoom("xyz789", roomId)      │         │
       │        └────────────────┬────────────────┘         │
       │                         │                          │
       │  {type: "send-private-  │                          │
       │   message",             │                          │
       │   payload: {to:"xyz789",│                          │
       │    text: "Hey Jane!"}}  │                          │
       │ ────────────────────────>                          │
       │                         │                          │
       │        ┌────────────────┴────────────────┐         │
       │        │ messageData = {                 │         │
       │        │   sender: "John",               │         │
       │        │   text: "Hey Jane!",            │         │
       │        │   time: "...",                  │         │
       │        │   from: "abc123"                │         │
       │        │ }                               │         │
       │        │ emitToRoom(roomId, ...)         │         │
       │        └────────────────┬────────────────┘         │
       │                         │                          │
       │  {type: "receive-       │  {type: "receive-        │
       │   private-message",...} │   private-message",...}  │
       │ <────────────────────────                          │
       │                         │ ─────────────────────────>
       │                         │                          │
```

### Connection Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    CONNECTION FLOW                               │
└─────────────────────────────────────────────────────────────────┘

  CLIENT                                              SERVER
  ──────                                              ──────
     │                                                   │
     │  WebSocket connection request                     │
     │  ws://server:3000                                 │
     │ ──────────────────────────────────────────────────>
     │                                                   │
     │                          ┌────────────────────────┴─┐
     │                          │ wss.on("connection")     │
     │                          │ clientId = generateId()  │
     │                          │ addUser(clientId, ws)    │
     │                          └────────────────────────┬─┘
     │                                                   │
     │  {type: "connected",                              │
     │   payload: {clientId: "abc123def456"}}            │
     │ <──────────────────────────────────────────────────
     │                                                   │
     │  {type: "join-global",                            │
     │   payload: {username: "John"}}                    │
     │ ──────────────────────────────────────────────────>
     │                                                   │
     │                          ┌────────────────────────┴─┐
     │                          │ setUsername(id, "John")  │
     │                          │ joinRoom(id, "global")   │
     │                          │ broadcastOnlineUsers()   │
     │                          └────────────────────────┬─┘
     │                                                   │
     │  {type: "online-users",                           │
     │   payload: [{username, clientId}, ...]}           │
     │ <──────────────────────────────────────────────────
     │                                                   │
```

---

## Room Management

### Room Types

| Room | Format | Purpose |
|------|--------|---------|
| Global | `"global"` | All users broadcast room |
| Private | `"clientId1_clientId2"` | 1-to-1 chat room |

### Room Operations

```javascript
// Join room
joinRoom("abc123", "global");
// rooms.get("global") = Set { "abc123" }

// Private room (IDs sorted alphabetically)
const roomId = getPrivateRoomId("xyz789", "abc123");
// roomId = "abc123_xyz789"

joinRoom("abc123", roomId);
joinRoom("xyz789", roomId);
// rooms.get("abc123_xyz789") = Set { "abc123", "xyz789" }

// Leave all rooms on disconnect
leaveAllRooms("abc123");
// Removes from "global" and "abc123_xyz789"
```

---

## API Reference

### WebSocket Events

#### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `connected` | `{clientId: string}` | Connection established |
| `online-users` | `[{username, clientId}]` | Online users list |
| `receive-global-message` | `{sender, text, time}` | Global chat message |
| `typing-global` | `{username}` | Someone typing in global |
| `receive-private-message` | `{sender, text, time, from}` | Private message |
| `typing-private` | `{from, username}` | Target typing indicator |

#### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join-global` | `{username}` | Join global chat |
| `send-global-message` | `{text}` | Send global message |
| `typing-global` | `{}` | Typing in global |
| `get-online-users` | `{}` | Request users list |
| `join-private` | `{targetClientId}` | Start private chat |
| `send-private-message` | `{to, text}` | Send private message |
| `typing-private` | `{to}` | Typing in private |

---

## Data Structures

### User Object
```javascript
{
  ws: WebSocket,           // WebSocket connection
  username: "John",        // Display name
  clientId: "abc123def456" // Unique identifier
}
```

### Message Object
```javascript
{
  sender: "John",
  text: "Hello everyone!",
  time: "2024-01-15T10:30:00.000Z",  // ISO string
  from: "abc123"  // Only for private messages
}
```

### Online Users Array
```javascript
[
  { clientId: "abc123", username: "John" },
  { clientId: "def456", username: "Jane" },
  { clientId: "ghi789", username: "Bob" }
]
```

---

## Configuration

### Environment Variables (`.env`)
```env
PORT=3000
```

### Server Binding

```javascript
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';  // Listen on all interfaces

server.listen(PORT, HOST, () => {
  console.log(`WebSocket Server running on http://${HOST}:${PORT}`);
});
```

---

## Error Handling

### WebSocket State Check

```javascript
function sendMessage(ws, type, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}
```

### Message Parsing

```javascript
ws.on("message", (raw) => {
  try {
    const { type, payload } = JSON.parse(raw.toString());
    // Handle message
  } catch (error) {
    console.error("Error parsing message:", error);
  }
});
```

### Connection Cleanup

```javascript
ws.on("close", () => {
  leaveAllRooms(clientId);
  removeUser(clientId);
  broadcastOnlineUsers(wss);
});
```

---

## Running the Server

```bash
# Install dependencies
npm install

# Development (with auto-restart)
npm run dev

# Production
npm start

# Server runs on http://0.0.0.0:3000
```

---

## Debugging

### Console Logs

The server logs important events:

```
WebSocket Server running on http://0.0.0.0:3000
New client connected: abc123def456
Received: join-global -> {username: "John"}
User John joined global room
Broadcasting online users: [{username: "John", clientId: "abc123def456"}]
Received: send-global-message -> {text: "Hello!"}
Client disconnected: abc123def456
```

---

## Key Differences from Socket.IO Version

| Aspect | Socket.IO | WebSocket (Current) |
|--------|-----------|---------------------|
| Package | `socket.io` | `ws` |
| Setup | `new Server(http)` | `new WebSocketServer({server})` |
| Events | `socket.emit(event, data)` | `ws.send(JSON.stringify({type, payload}))` |
| Rooms | `socket.join(room)` | Manual Map-based rooms |
| Broadcast | `io.to(room).emit()` | Custom `emitToRoom()` |
| Client ID | `socket.id` (auto) | Custom `generateClientId()` |
| Auto-reconnect | Built-in | Client responsibility |

---

## Security Considerations

### Current State (Development)
- No authentication
- No input validation
- In-memory storage (data lost on restart)

### Production Recommendations
1. **Authentication** - JWT tokens for user verification
2. **Input Validation** - Sanitize all inputs
3. **Rate Limiting** - Prevent spam/DoS
4. **Database** - Persistent storage (MongoDB, PostgreSQL)
5. **SSL/TLS** - Use `wss://` protocol
6. **Helmet.js** - Security headers

---

## Future Improvements

1. **Authentication** - JWT-based user authentication
2. **Message Persistence** - Store messages in database
3. **Rate Limiting** - Prevent spam/abuse
4. **Heartbeat** - Keep-alive ping/pong mechanism
5. **Clustering** - Redis adapter for multiple instances
6. **Message History** - Load previous messages on join
7. **User Presence** - Last seen, away status
8. **File Upload** - Media message support
9. **Error Recovery** - Graceful error handling
10. **Logging** - Structured logging with Winston/Pino

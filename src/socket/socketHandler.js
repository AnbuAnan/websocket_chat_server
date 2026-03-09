const {
  generateClientId,
  addUser,
  removeUser,
  getUser,
  getUserByWs,
  getAllUsers,
  joinRoom,
  getRoomMemberConnections,
} = require("./userStore");
const { createPrivateRoom } = require("../utils/roomHelper");

// Helper to send JSON message to a WebSocket
function sendMessage(ws, type, payload) {
  if (ws.readyState === 1) {
    // WebSocket.OPEN
    ws.send(JSON.stringify({ type, payload }));
  }
}

// Broadcast to all connected clients
function broadcast(wss, type, payload) {
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      sendMessage(client, type, payload);
    }
  });
}

// Broadcast to a specific room
function broadcastToRoom(roomName, type, payload, excludeClientId = null) {
  const members = getRoomMemberConnections(roomName);
  members.forEach((user) => {
    if (user.clientId !== excludeClientId && user.ws.readyState === 1) {
      sendMessage(user.ws, type, payload);
    }
  });
}

// Broadcast to a room including sender
function emitToRoom(roomName, type, payload) {
  const members = getRoomMemberConnections(roomName);
  members.forEach((user) => {
    if (user.ws.readyState === 1) {
      sendMessage(user.ws, type, payload);
    }
  });
}

function websocketHandler(wss) {
  wss.on("connection", (ws) => {
    // Generate a unique client ID for this connection
    const clientId = generateClientId();
    console.log("Client connected:", clientId);

    // Send client their ID
    sendMessage(ws, "connected", { clientId });

    // Handle incoming messages
    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());
        const { type, payload } = message;

        switch (type) {
          case "join-global":
            handleJoinGlobal(wss, ws, clientId, payload);
            break;

          case "send-global-message":
            handleGlobalMessage(ws, clientId, payload);
            break;

          case "typing-global":
            handleTypingGlobal(clientId);
            break;

          case "get-online-users":
            handleGetOnlineUsers(ws);
            break;

          case "join-private":
            handleJoinPrivate(clientId, payload);
            break;

          case "send-private-message":
            handlePrivateMessage(clientId, payload);
            break;

          case "typing-private":
            handleTypingPrivate(clientId, payload);
            break;

          default:
            console.log("Unknown message type:", type);
        }
      } catch (error) {
        console.error("Error parsing message:", error);
      }
    });

    // Handle disconnection
    ws.on("close", () => {
      const user = getUser(clientId);
      if (user) {
        console.log("Client disconnected:", clientId, user.username);
        removeUser(clientId);
        // Broadcast updated user list
        broadcast(wss, "online-users", getAllUsers());
      }
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
    });
  });

  // Handler functions
  function handleJoinGlobal(wss, ws, clientId, payload) {
    const { username } = payload;
    console.log(`User "${username}" joining global room (client: ${clientId})`);

    addUser(clientId, username, ws);
    joinRoom(clientId, "global");

    const allUsers = getAllUsers();
    console.log("Online users:", allUsers);

    // Broadcast to all clients
    broadcast(wss, "online-users", allUsers);
  }

  function handleGlobalMessage(ws, clientId, payload) {
    const user = getUser(clientId);
    const { text } = payload;
    console.log(`Message from ${user?.username || "unknown"}: "${text}"`);

    if (!user) return;

    const messageData = {
      sender: user.username,
      text,
      time: new Date().toISOString(),
    };

    // Emit to global room (including sender)
    emitToRoom("global", "receive-global-message", messageData);
  }

  function handleTypingGlobal(clientId) {
    const user = getUser(clientId);
    if (!user) return;

    console.log(`${user.username} is typing...`);

    // Broadcast to global room except sender
    broadcastToRoom(
      "global",
      "typing-global",
      { username: user.username },
      clientId,
    );
  }

  function handleGetOnlineUsers(ws) {
    const allUsers = getAllUsers();
    sendMessage(ws, "online-users", allUsers);
  }

  function handleJoinPrivate(clientId, payload) {
    const { targetClientId } = payload;
    const room = createPrivateRoom(clientId, targetClientId);
    joinRoom(clientId, room);
    console.log(`User ${clientId} joined private room: ${room}`);
  }

  function handlePrivateMessage(clientId, payload) {
    const user = getUser(clientId);
    const { to, text } = payload;

    if (!user) {
      console.log("User not found for client:", clientId);
      return;
    }

    const room = createPrivateRoom(clientId, to);
    console.log(
      `Private message from ${user.username} (${clientId}) to room ${room}: "${text}"`,
    );

    const messageData = {
      sender: user.username,
      senderClientId: clientId,
      text,
      time: new Date().toISOString(),
    };

    // Emit to private room (including sender)
    emitToRoom(room, "receive-private-message", messageData);
  }

  function handleTypingPrivate(clientId, payload) {
    const user = getUser(clientId);
    const { to } = payload;

    if (!user) return;

    const room = createPrivateRoom(clientId, to);

    // Broadcast to private room except sender
    broadcastToRoom(
      room,
      "typing-private",
      {
        from: clientId,
        username: user.username,
      },
      clientId,
    );
  }
}

module.exports = websocketHandler;

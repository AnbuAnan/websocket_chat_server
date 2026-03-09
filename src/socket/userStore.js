// Store users with their WebSocket connections
// { odlclientId: { clientId, username, ws, rooms: Set } }
let users = {};

// Store rooms with their members
// { roomName: Set of clientIds }
let rooms = {};

function generateClientId() {
  return 'client_' + Math.random().toString(36).substr(2, 9);
}

function addUser(clientId, username, ws) {
  users[clientId] = {
    clientId,
    username,
    ws,
    rooms: new Set()
  };
}

function removeUser(clientId) {
  const user = users[clientId];
  if (user) {
    // Leave all rooms
    user.rooms.forEach(room => {
      leaveRoom(clientId, room);
    });
    delete users[clientId];
  }
}

function getUser(clientId) {
  return users[clientId];
}

function getUserByWs(ws) {
  return Object.values(users).find(user => user.ws === ws);
}

function getAllUsers() {
  return Object.values(users).map(({ clientId, username }) => ({ clientId, username }));
}

// Room management
function joinRoom(clientId, roomName) {
  const user = users[clientId];
  if (!user) return;

  if (!rooms[roomName]) {
    rooms[roomName] = new Set();
  }
  rooms[roomName].add(clientId);
  user.rooms.add(roomName);
}

function leaveRoom(clientId, roomName) {
  const user = users[clientId];
  if (user) {
    user.rooms.delete(roomName);
  }
  if (rooms[roomName]) {
    rooms[roomName].delete(clientId);
    if (rooms[roomName].size === 0) {
      delete rooms[roomName];
    }
  }
}

function getRoomMembers(roomName) {
  return rooms[roomName] ? Array.from(rooms[roomName]) : [];
}

function getRoomMemberConnections(roomName) {
  const members = getRoomMembers(roomName);
  return members
    .map(clientId => users[clientId])
    .filter(user => user && user.ws);
}

module.exports = {
  generateClientId,
  addUser,
  removeUser,
  getUser,
  getUserByWs,
  getAllUsers,
  joinRoom,
  leaveRoom,
  getRoomMembers,
  getRoomMemberConnections
};

require('dotenv').config();
const createServer = require('./config/server');
const websocketHandler = require('./socket/socketHandler');

const { server, wss } = createServer();

websocketHandler(wss);

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`WebSocket Server running on http://${HOST}:${PORT}`);
});

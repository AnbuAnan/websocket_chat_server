const express = require("express");
const http = require("http");
const cors = require("cors");
const { WebSocketServer } = require("ws");

function createServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Health check endpoint
  app.get("/", (req, res) => {
    res.json({ status: "ok", message: "WebSocket Chat server running" });
  });

  const server = http.createServer(app);

  // Create WebSocket server attached to HTTP server
  const wss = new WebSocketServer({ server });

  return { app, server, wss };
}

module.exports = createServer;

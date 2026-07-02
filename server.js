const http = require('http');
const express = require('express');
const app = express();
const path = require('path');
const io = require('socket.io');
const session = require('express-session');
const bodyParser = require('body-parser');

const config = require('./config');

// Routes
const routes = require('./routes');

// Socket.IO event logic
const { registerSocketHandlers } = require('./socketHandlers');

// Setup session middleware
const sessionMiddleware = session({
  secret: config.session.secret,
  resave: false,
  saveUninitialized: false
});
app.use(sessionMiddleware);

// Parse incoming requests
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// Log requests to static files (for debugging)
app.use((req, res, next) => {
  if (req.url.startsWith('/uploads/')) {
    console.log(`Serving static file: ${req.url}`);
  }
  next();
});

// Serve static files from "public"
app.use(express.static(path.join(__dirname, 'public')));

// Mount all HTTP routes
app.use('/', routes);

// Create and start the HTTP server
const httpServer = http.createServer(app);
const socketServer = io(httpServer);

// Share sessions with Socket.IO
socketServer.use((socket, next) => {
  sessionMiddleware(socket.request, socket.request.res || {}, next);
});

// Online users tracking (shared across all connected sockets)
const onlineUsers = new Set();

socketServer.on('connection', (socket) => {
  const session = socket.request.session;
  if (!session.user) {
    socket.disconnect(true);
    return;
  }
  const username = session.user.username;

  socket.emit('set username', username);
  onlineUsers.add(username);
  socket.join(username);

  socketServer.emit('updateUserList', Array.from(onlineUsers));

  // All message/typing/call/profile/search event listeners
  registerSocketHandlers(socketServer, socket, onlineUsers);
});

httpServer.listen(config.port, () => {
  console.log(`HTTP Server listening on port ${config.port}`);
});
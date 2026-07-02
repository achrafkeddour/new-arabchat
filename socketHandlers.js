// socketHandlers.js
// All Socket.IO event listeners live here. server.js only creates the
// connection and calls registerSocketHandlers() for each connected socket.
// As the app grows, this can be split further (e.g. into
// socketHandlers/messages.js, socketHandlers/calls.js) — but one file
// is enough for now.

const axios = require('axios');
const config = require('./config');
const pool = require('./database');
const { getMessages, saveMessage } = require('./chatController');

/**
 * Registers all event listeners for a single connected socket.
 * @param {import('socket.io').Server} io - the Socket.IO server instance
 * @param {import('socket.io').Socket} socket - the connected socket
 * @param {Set<string>} onlineUsers - shared set of online usernames
 */
function registerSocketHandlers(io, socket, onlineUsers) {
  const username = socket.request.session.user.username;

  socket.on('private message', async ({ recipient, message, imageUrl }) => {
    try {
      if (recipient === config.ai.assistantName) {
        const res = await axios.post(`${config.ai.apiUrl}?key=${config.ai.apiKey}`, {
          contents: [{ parts: [{ text: message }] }]
        }, {
          headers: { "Content-Type": "application/json" }
        });
        const aiReply = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I couldn't process that.";
        const messageId = Date.now();
        socket.emit('private message', { sender: config.ai.assistantName, message: aiReply, id: messageId });
      } else {
        const messageId = await saveMessage(username, recipient, message, imageUrl);
        io.to(recipient).emit('private message', { sender: username, message, imageUrl, id: messageId });
        socket.emit('private message', { sender: username, message, imageUrl, id: messageId });
      }
    } catch (err) {
      console.error('Error processing message:', err);
      if (recipient === config.ai.assistantName) {
        socket.emit('private message', { sender: config.ai.assistantName, message: "Error connecting to AI.", id: Date.now() });
      }
    }
  });

  socket.on('typing', ({ recipient }) => {
    io.to(recipient).emit('typing', { sender: username });
  });

  socket.on('stop typing', ({ recipient }) => {
    io.to(recipient).emit('stop typing', { sender: username });
  });

  socket.on('call user', ({ recipient, offer, video }) => {
    console.log(`Call from ${username} to ${recipient}, video: ${video}`);
    io.to(recipient).emit('call user', { caller: username, offer, video });
  });

  socket.on('answer call', ({ recipient, answer }) => {
    console.log(`Answer from ${username} to ${recipient}`);
    io.to(recipient).emit('answer call', { answer });
  });

  socket.on('webrtc signal', ({ recipient, signal }) => {
    console.log(`Signal from ${username} to ${recipient}`);
    io.to(recipient).emit('webrtc signal', { signal });
  });

  socket.on('end call', ({ recipient }) => {
    console.log(`Call ended by ${username} to ${recipient}`);
    io.to(recipient).emit('call ended');
  });

  socket.on('get messages', async ({ withUser }) => {
    try {
      const messages = await getMessages(username, withUser);
      socket.emit('message history', messages);
    } catch (err) {
      console.error('Error retrieving messages:', err);
      socket.emit('message history', []);
    }
  });

  socket.on('delete message', async ({ messageId, recipient }) => {
    try {
      await pool.query('DELETE FROM messages WHERE id = ? AND sender = ?', [messageId, username]);
      io.to(recipient).emit('message deleted', { messageId });
      socket.emit('message deleted', { messageId });
    } catch (err) {
      console.error('Error deleting message:', err);
    }
  });

  socket.on('message read', async ({ messageId, recipient }) => {
    try {
      await pool.query('UPDATE messages SET readd = 1 WHERE id = ?', [messageId]);
      io.to(recipient).emit('message read', { messageId });
    } catch (err) {
      console.error('Error updating message read status:', err);
    }
  });

  socket.on('get user profile', async ({ username: targetUsername }) => {
    try {
      const [rows] = await pool.query('SELECT username, sexe, dob, name FROM users WHERE username = ?', [targetUsername]);
      if (rows.length > 0) {
        socket.emit('user profile', { ...rows[0], status: onlineUsers.has(targetUsername) ? 'Online' : 'Offline' });
      }
    } catch (err) {
      console.error('Error fetching user profile:', err);
    }
  });

  socket.on('search users', async ({ query }) => {
    try {
      const [rows] = await pool.query(
        'SELECT username FROM users WHERE username LIKE ?',
        [`%${query}%`]
      );
      const users = rows.map(row => ({
        username: row.username,
        online: onlineUsers.has(row.username)
      }));
      socket.emit('user search results', users);
    } catch (err) {
      console.error('Error searching users:', err);
      socket.emit('user search results', []);
    }
  });

  socket.on('get conversation list', async () => {
    try {
      const [rows] = await pool.query(
        `SELECT DISTINCT sender AS username
         FROM messages
         WHERE recipient = ?
         UNION
         SELECT DISTINCT recipient AS username
         FROM messages
         WHERE sender = ?
         ORDER BY username`,
        [username, username]
      );
      const users = rows.map(row => ({
        username: row.username,
        online: onlineUsers.has(row.username)
      }));
      socket.emit('conversation list', users);
    } catch (err) {
      console.error('Error fetching conversation list:', err);
      socket.emit('conversation list', []);
    }
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(username);
    io.emit('updateUserList', Array.from(onlineUsers));
  });
}

module.exports = { registerSocketHandlers };
// routes.js
// All HTTP routes live here. server.js only mounts this file.
// As the app grows, this can later be split into routes/auth.js,
// routes/chat.js, etc. — but one file is enough for now.

const express = require('express');
const multer = require('multer');
const path = require('path');
const config = require('./config');

const { register, login, logout } = require('./authController');

const router = express.Router();

// Multer configuration for image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, config.upload.destination);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});
const upload = multer({ storage });

// Auth routes
router.post('/register', register);
router.post('/login', login);
router.get('/logout', logout);

// Endpoint for image uploads
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).send('No file uploaded.');
  const imageUrl = '/uploads/' + req.file.filename;
  res.json({ imageUrl });
});

// Protect the chat page – only allow authenticated users
router.get('/chat/chat.html', (req, res) => {
  if (!req.session.user) {
    console.log('No user session found, redirecting to /index.html');
    return res.redirect('/index.html');
  }
  console.log(`Serving chat.html for user: ${req.session.user.username}`);
  res.sendFile(path.join(__dirname, 'public', 'chat', 'chat.html'));
});

module.exports = router;
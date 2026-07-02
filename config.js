// config.js
// Central place for every configuration value used across the app.
// When you fork this app or swap a service (AI provider, DB, etc.),
// this is the only file you should need to touch.

module.exports = {
  port: process.env.PORT || 3000,

  session: {
    secret: 'your_secret_key' // Change to a secure key in production
  },

  db: {
    host: 'localhost',
    user: 'achraf',
    password: 'password123',
    database: 'arabchat',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4'
  },

  // Generic AI assistant config.
  // Not tied to a specific provider — swap apiUrl/apiKey/requestBuilder
  // and reply extraction later without touching any other file.
//  ai: {
//    assistantName: 'AI Assistant', // must match the frontend's "AI Assistant" checks
//
//    
//  },

  upload: {
    destination: 'public/uploads/'
  }
};

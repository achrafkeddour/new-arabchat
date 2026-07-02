// database.js
const mysql = require('mysql2/promise');
const config = require('./config');

const pool = mysql.createPool(config.db);

(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('Database connected successfully');
    connection.release();
  } catch (err) {
    console.error('Database connection failed:', err);
    process.exit(1);
  }
})();

module.exports = pool;
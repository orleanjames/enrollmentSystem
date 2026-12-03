require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');

const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes = require('./routes/admin');
const { asyncHandler, verifyDocumentToken, uploadDir, jwtSecret } = require('./utils');

jwtSecret(); // stop at startup if the secret is missing or unsafe

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);

// Uploaded enrollment documents, opened through short-lived signed links
app.get('/api/files/enrollments/:id/:type', asyncHandler(async (req, res) => {
  const { id, type } = req.params;
  if (!verifyDocumentToken(req.query.token, id, type)) {
    return res.status(403).json({ message: 'This file link has expired. Open the application again.' });
  }
  const [[doc]] = await pool.query(
    'SELECT stored_name, mime_type FROM enrollment_documents WHERE enrollment_id=? AND document_type=?', [id, type]
  );
  if (!doc) return res.status(404).json({ message: 'File was not found.' });
  res.type(doc.mime_type);
  res.sendFile(path.join(uploadDir, path.basename(doc.stored_name)));
}));

app.use((err, _req, res, _next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Uploaded files must be 10 MB or smaller.' });
  }
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ message: err.message || 'File upload error.' });
  }
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
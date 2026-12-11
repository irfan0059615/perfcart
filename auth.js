// JWT Authentication Middleware for PerfCart API
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'perfcart-secret-key-6cs007';
const TOKEN_EXPIRY = '2h';

// Generate a signed JWT for a user session
export function signToken(payload) {
  return jwt.sign(
    { userId: payload.userId, email: payload.email, name: payload.name },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

// Required authentication: rejects with 401 if no valid token
export function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
}

// Optional authentication: attaches user if token present, but does not block
export function optionalToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
  } catch {
    req.user = null;
  }
  next();
}

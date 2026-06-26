const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    const error = new Error('Unauthorized');
    error.status = 401;
    return next(error);
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.type && decoded.type !== 'access') {
      const authError = new Error('Invalid token type');
      authError.status = 401;
      authError.code = 'INVALID_TOKEN_TYPE';
      return next(authError);
    }

    const user = await User.findById(decoded.id).select('_id email tokenVersion');

    if (!user) {
      const authError = new Error('Unauthorized');
      authError.status = 401;
      authError.code = 'UNAUTHORIZED';
      return next(authError);
    }

    if ((decoded.tokenVersion ?? 0) !== user.tokenVersion) {
      const authError = new Error('Session expired. Please login again');
      authError.status = 401;
      authError.code = 'SESSION_EXPIRED';
      return next(authError);
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      tokenVersion: user.tokenVersion
    };

    next();
  } catch (error) {
    error.status = 401;
    error.code = error.code || 'UNAUTHORIZED';
    next(error);
  }
};
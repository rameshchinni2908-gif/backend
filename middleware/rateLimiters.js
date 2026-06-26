const rateLimit = require('express-rate-limit');

const createLimitHandler = (message) => (req, res, next) => {
    const error = new Error(message);
    error.status = 429;
    error.code = 'RATE_LIMITED';
    return next(error);
};

exports.loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many login attempts. Please try again later.')
});

exports.changePasswordRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 8,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many password change attempts. Please try again later.')
});

exports.forgotPasswordRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many forgot password attempts. Please try again later.')
});

exports.refreshTokenRateLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createLimitHandler('Too many token refresh attempts. Please try again later.')
});
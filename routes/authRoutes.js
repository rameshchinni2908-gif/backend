const express = require('express');

const router = express.Router();

const {
  register,
  login,
  refreshToken,
  logout,
  changePassword,
  forgotPassword,
  resetPassword
} = require('../controllers/authController');
const auth = require('../middleware/authMiddleware');
const {
  validateBody
} = require('../middleware/validateRequest');
const {
  loginRateLimiter,
  changePasswordRateLimiter,
  forgotPasswordRateLimiter,
  refreshTokenRateLimiter
} = require('../middleware/rateLimiters');
const {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} = require('../validations/authValidation');

const asyncHandler = require('../utils/asyncHandler');

router.post('/register', validateBody(registerSchema), asyncHandler(register));

router.post('/login', loginRateLimiter, validateBody(loginSchema), asyncHandler(login));

router.post(
  '/refresh-token',
  refreshTokenRateLimiter,
  asyncHandler(refreshToken)
);

router.post('/logout', auth, asyncHandler(logout));

router.patch(
  '/change-password',
  auth,
  changePasswordRateLimiter,
  validateBody(changePasswordSchema),
  asyncHandler(changePassword)
);

router.post(
  '/forgot-password',
  forgotPasswordRateLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(forgotPassword)
);

router.post('/reset-password', validateBody(resetPasswordSchema), asyncHandler(resetPassword));

module.exports = router;
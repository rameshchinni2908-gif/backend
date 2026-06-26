const { z } = require('zod');

const email = z.string()
    .email('Invalid email format')
    .trim()
    .toLowerCase();

exports.registerSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
    email,
    password: z.string().min(8, 'Password must be at least 8 characters').max(128, 'Password is too long')
});

exports.loginSchema = z.object({
    email,
    password: z.string().min(1, 'Password is required')
});

exports.changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128, 'New password is too long')
});

exports.refreshTokenSchema = z.object({
    refreshToken: z.string().min(1, 'Refresh token is required')
});

exports.forgotPasswordSchema = z.object({
    email
});

exports.resetPasswordSchema = z.object({
    token: z.string().min(1, 'Reset token is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128, 'New password is too long')
});
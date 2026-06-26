const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { enqueueEmailJob } = require('../services/emailQueue');

const ACCESS_TOKEN_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
const REFRESH_TOKEN_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

const hashToken = (value) => crypto.createHash('sha256').update(value).digest('hex');

const createAccessToken = (user) => jwt.sign(
    {
        id: user._id,
        tokenVersion: user.tokenVersion,
        type: 'access'
    },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
);

const createRefreshToken = (user) => jwt.sign(
    {
        id: user._id,
        tokenVersion: user.tokenVersion,
        type: 'refresh'
    },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
);

const saveRefreshToken = async (user, refreshToken) => {
    const decoded = jwt.decode(refreshToken);
    user.refreshTokenHash = hashToken(refreshToken);
    user.refreshTokenExpiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : null;
    await user.save();
};

const issueSessionTokens = async (user) => {
    const accessToken = createAccessToken(user);
    const refreshToken = createRefreshToken(user);
    await saveRefreshToken(user, refreshToken);

    return {
        accessToken,
        refreshToken,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN
    };
};

exports.register =
    async (req, res, next) => {
        const { name, email, password } = req.body || {};

        if (!name || !email || !password) {
            const error = new Error('Missing required fields: name, email, password');
            error.status = 400;
            return next(error);
        }

        const hash = await bcrypt.hash(password, 10);

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            const error = new Error('Email already registered');
            error.status = 409;
            return next(error);
        }

        const user = await User.create({
            name,
            email,
            password: hash
        });

        res.status(201).json({
            id: user._id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt
        });
    };

exports.login =
    async (req, res, next) => {
        const { email, password } = req.body || {};

        if (!email || !password) {
            await enqueueEmailJob({
                to: email,
                subject: 'Failed login attempt detected',
                template: 'login-failed',
                templateData: {
                    timestamp: new Date().toISOString(),
                    reason: 'Missing email or password'
                },
                text: `A login attempt failed for your account on ${new Date().toISOString()}. Reason: Missing email or password.`
            });

            const error = new Error('Missing email or password');
            error.status = 400;
            return next(error);
        }

        const user = await User.findOne({ email });

        if (!user) {
            await enqueueEmailJob({
                to: email,
                subject: 'Failed login attempt detected',
                template: 'login-failed',
                templateData: {
                    timestamp: new Date().toISOString(),
                    reason: 'User not found'
                },
                text: `A login attempt failed for this email on ${new Date().toISOString()}. Reason: User not found.`
            });

            const error = new Error('User not found');
            error.status = 400;
            return next(error);
        }

        const valid = await bcrypt.compare(
            password,
            user.password
        );

        if (!valid) {
            await enqueueEmailJob({
                to: user.email,
                subject: 'Failed login attempt detected',
                template: 'login-failed',
                templateData: {
                    name: user.name,
                    timestamp: new Date().toISOString(),
                    reason: 'Invalid password'
                },
                text: `A login attempt with an incorrect password was blocked on ${new Date().toISOString()}.`
            });

            const error = new Error('Invalid Login');
            error.status = 400;
            return next(error);
        }

        user.lastLoginAt = new Date();
        const tokens = await issueSessionTokens(user);

        res.json({
            token: tokens.accessToken,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });
    };

exports.refreshToken =
    async (req, res, next) => {
        const { refreshToken } = req.body;

        let decoded;

        try {
            decoded = jwt.verify(
                refreshToken,
                process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
            );
        } catch (error) {
            const authError = new Error('Invalid refresh token');
            authError.status = 401;
            authError.code = 'INVALID_REFRESH_TOKEN';
            return next(authError);
        }

        if (decoded.type !== 'refresh') {
            const authError = new Error('Invalid refresh token type');
            authError.status = 401;
            authError.code = 'INVALID_REFRESH_TOKEN';
            return next(authError);
        }

        const user = await User.findById(decoded.id);

        if (!user || user.tokenVersion !== decoded.tokenVersion) {
            const authError = new Error('Session expired. Please login again');
            authError.status = 401;
            authError.code = 'SESSION_EXPIRED';
            return next(authError);
        }

        if (!user.refreshTokenHash || user.refreshTokenHash !== hashToken(refreshToken)) {
            const authError = new Error('Refresh token revoked');
            authError.status = 401;
            authError.code = 'REFRESH_TOKEN_REVOKED';
            return next(authError);
        }

        if (user.refreshTokenExpiresAt && user.refreshTokenExpiresAt < new Date()) {
            const authError = new Error('Refresh token expired');
            authError.status = 401;
            authError.code = 'REFRESH_TOKEN_EXPIRED';
            return next(authError);
        }

        const tokens = await issueSessionTokens(user);

        res.json({
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn
        });
    };

exports.logout =
    async (req, res, next) => {
        const user = await User.findById(req.user.id);

        if (!user) {
            const error = new Error('User not found');
            error.status = 404;
            return next(error);
        }

        user.tokenVersion += 1;
        user.refreshTokenHash = undefined;
        user.refreshTokenExpiresAt = undefined;
        await user.save();

        res.json({ msg: 'Logged out successfully' });
    };

exports.changePassword =
    async (req, res, next) => {
        const { currentPassword, newPassword } = req.body || {};

        if (!currentPassword || !newPassword) {
            const error = new Error('Missing currentPassword or newPassword');
            error.status = 400;
            return next(error);
        }

        const user = await User.findById(req.user.id);

        if (!user) {
            const error = new Error('User not found');
            error.status = 404;
            return next(error);
        }

        const valid = await bcrypt.compare(currentPassword, user.password);

        if (!valid) {
            await enqueueEmailJob({
                to: user.email,
                subject: 'Failed password change attempt',
                template: 'password-change-failed',
                templateData: {
                    name: user.name,
                    timestamp: new Date().toISOString()
                },
                text: `A password change attempt failed due to incorrect current password on ${new Date().toISOString()}.`
            });

            const error = new Error('Current password is incorrect');
            error.status = 400;
            return next(error);
        }

        user.password = await bcrypt.hash(newPassword, 10);
        user.lastPasswordChangeAt = new Date();
        user.tokenVersion += 1;
        user.refreshTokenHash = undefined;
        user.refreshTokenExpiresAt = undefined;
        await user.save();

        await enqueueEmailJob({
            to: user.email,
            subject: 'Password changed successfully',
            template: 'password-changed',
            templateData: {
                name: user.name,
                timestamp: new Date().toISOString()
            },
            text: `Your password was changed on ${new Date().toISOString()}. If this was not you, contact support immediately.`
        });

        res.json({ msg: 'Password updated successfully' });
    };

exports.forgotPassword =
    async (req, res, next) => {
        const { email } = req.body;

        const user = await User.findOne({ email });

        if (!user) {
            return res.json({
                msg: 'If an account exists, a reset link has been sent.'
            });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        user.resetPasswordTokenHash = hashToken(resetToken);
        user.resetPasswordExpiresAt = new Date(Date.now() + (60 * 60 * 1000));
        await user.save();

        const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        const resetUrl = `${baseUrl}/reset-password?token=${resetToken}`;

        await enqueueEmailJob({
            to: user.email,
            subject: 'Reset your password',
            template: 'forgot-password',
            templateData: {
                name: user.name,
                resetUrl
            },
            text: `Reset your password using this link: ${resetUrl}`
        });

        res.json({
            msg: 'If an account exists, a reset link has been sent.'
        });
    };

exports.resetPassword =
    async (req, res, next) => {
        const { token, newPassword } = req.body;

        const hashedToken = hashToken(token);

        const user = await User.findOne({
            resetPasswordTokenHash: hashedToken,
            resetPasswordExpiresAt: { $gt: new Date() }
        });

        if (!user) {
            const error = new Error('Invalid or expired reset token');
            error.status = 400;
            error.code = 'INVALID_RESET_TOKEN';
            return next(error);
        }

        user.password = await bcrypt.hash(newPassword, 10);
        user.lastPasswordChangeAt = new Date();
        user.tokenVersion += 1;
        user.refreshTokenHash = undefined;
        user.refreshTokenExpiresAt = undefined;
        user.resetPasswordTokenHash = undefined;
        user.resetPasswordExpiresAt = undefined;
        await user.save();

        await enqueueEmailJob({
            to: user.email,
            subject: 'Password changed successfully',
            template: 'password-changed',
            templateData: {
                name: user.name,
                timestamp: new Date().toISOString()
            },
            text: `Your password was changed on ${new Date().toISOString()}. If this was not you, contact support immediately.`
        });

        res.json({ msg: 'Password reset successful' });
    };
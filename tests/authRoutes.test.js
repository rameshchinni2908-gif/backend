import express from 'express';
import request from 'supertest';
import { createRequire } from 'module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const proxyquire = require('proxyquire').noCallThru();

process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'refresh-secret';

const userModelMock = {
    findOne: vi.fn(),
    findById: vi.fn(),
    create: vi.fn()
};

const emailQueueMock = {
    enqueueEmailJob: vi.fn(),
    startEmailWorker: vi.fn(),
    isQueueEnabled: vi.fn(() => false)
};

const bcryptMock = {
    hash: vi.fn(),
    compare: vi.fn()
};

const errorMiddleware = require('../middleware/errorMiddleware');
const validateRequest = require('../middleware/validateRequest');
const authValidation = require('../validations/authValidation');
const asyncHandler = require('../utils/asyncHandler');

const authController = proxyquire('../controllers/authController', {
    '../models/User': userModelMock,
    '../services/emailQueue': emailQueueMock,
    bcryptjs: bcryptMock
});

const authRoutes = proxyquire('../routes/authRoutes', {
    '../controllers/authController': authController,
    '../middleware/authMiddleware': (req, res, next) => next(),
    '../middleware/validateRequest': validateRequest,
    '../middleware/rateLimiters': {
        loginRateLimiter: (req, res, next) => next(),
        changePasswordRateLimiter: (req, res, next) => next(),
        forgotPasswordRateLimiter: (req, res, next) => next(),
        refreshTokenRateLimiter: (req, res, next) => next()
    },
    '../validations/authValidation': authValidation,
    '../utils/asyncHandler': asyncHandler
});

const app = express();
app.use(express.json());
app.use((req, res, next) => {
    req.id = 'test-request-id';
    next();
});
app.use('/api/auth', authRoutes);
app.use(errorMiddleware);

describe('Auth routes', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('logs in and returns user plus access token cookie session', async () => {
        const save = vi.fn().mockResolvedValue(undefined);

        userModelMock.findOne.mockResolvedValue({
            _id: '507f1f77bcf86cd799439011',
            name: 'John',
            email: 'john@test.com',
            password: '$2b$10$N9qo8uLOickgx2ZMRZo4i.ej3jL5yQ5nNQ4Q3fK6GQZY2d6NQK5bG',
            tokenVersion: 0,
            save,
            lastLoginAt: null,
            refreshTokenHash: null,
            refreshTokenExpiresAt: null
        });

        bcryptMock.compare.mockResolvedValue(true);

        const response = await request(app)
            .post('/api/auth/login')
            .send({ email: 'john@test.com', password: 'password123' });

        expect(response.status).toBe(200);
        expect(response.body.user).toEqual({
            id: '507f1f77bcf86cd799439011',
            name: 'John',
            email: 'john@test.com'
        });
        expect(response.body.accessToken).toBeTruthy();
        expect(response.body.refreshToken).toBeUndefined();
        expect(response.headers['set-cookie']?.join(';')).toContain('refreshToken=');
        expect(save).toHaveBeenCalled();
    });

    it('returns standardized validation error payload', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({ email: 'bad-email', password: '' });

        expect(response.status).toBe(400);
        expect(response.body.code).toBe('VALIDATION_ERROR');
        expect(response.body.message).toBe('Validation failed');
        expect(response.body.requestId).toBeTruthy();
        expect(Array.isArray(response.body.details)).toBe(true);
    });

    it('queues forgot password email when account exists', async () => {
        const save = vi.fn().mockResolvedValue(undefined);

        userModelMock.findOne.mockResolvedValue({
            name: 'John',
            email: 'john@test.com',
            save
        });

        const response = await request(app)
            .post('/api/auth/forgot-password')
            .send({ email: 'john@test.com' });

        expect(response.status).toBe(200);
        expect(emailQueueMock.enqueueEmailJob).toHaveBeenCalledWith(expect.objectContaining({
            to: 'john@test.com',
            template: 'forgot-password'
        }));
        expect(save).toHaveBeenCalled();
    });
});
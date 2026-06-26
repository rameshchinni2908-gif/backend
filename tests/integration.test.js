import express from 'express';
import request from 'supertest';
import { createRequire } from 'module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const proxyquire = require('proxyquire').noCallThru();

process.env.JWT_SECRET = 'test-secret';

const taskModelMock = {
    create: vi.fn(),
    find: vi.fn(),
    countDocuments: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn()
};

const userModelMock = {
    findById: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn()
};

const emailQueueMock = {
    enqueueEmailJob: vi.fn(),
    startEmailWorker: vi.fn(),
    isQueueEnabled: vi.fn(() => false)
};

const errorMiddleware = require('../middleware/errorMiddleware');
const validateRequest = require('../middleware/validateRequest');
const taskValidation = require('../validations/taskValidation');
const authValidation = require('../validations/authValidation');
const asyncHandler = require('../utils/asyncHandler');

const authController = proxyquire('../controllers/authController', {
    '../models/User': userModelMock,
    '../services/emailQueue': emailQueueMock,
    bcryptjs: {
        hash: vi.fn(),
        compare: vi.fn()
    }
});

const taskController = proxyquire('../controllers/taskController', {
    '../models/Task': taskModelMock,
    '../models/User': userModelMock,
    '../services/emailQueue': emailQueueMock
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

const taskRoutes = proxyquire('../routes/taskRoutes', {
    '../controllers/taskController': taskController,
    '../middleware/authMiddleware': (req, res, next) => {
        req.user = { id: '507f1f77bcf86cd799439011', email: 'john@test.com', tokenVersion: 0 };
        next();
    },
    '../middleware/validateRequest': validateRequest,
    '../validations/taskValidation': taskValidation,
    '../utils/asyncHandler': asyncHandler
});

const app = express();
app.use(express.json());
app.use((req, res, next) => {
    req.id = 'integration-request-id';
    res.setHeader('x-request-id', req.id);
    next();
});
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        requestId: req.id,
        uptime: 1,
        timestamp: new Date().toISOString()
    });
});
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use(errorMiddleware);

describe('Integration: middleware and email triggers', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('returns request id on health checks', async () => {
        const response = await request(app).get('/health');

        expect(response.status).toBe(200);
        expect(response.headers['x-request-id']).toBeTruthy();
        expect(response.body.requestId).toBe(response.headers['x-request-id']);
    });

    it('returns standardized auth error payload', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({ email: 'bad-email', password: '' });

        expect(response.status).toBe(400);
        expect(response.body.code).toBe('VALIDATION_ERROR');
        expect(response.body.message).toBe('Validation failed');
        expect(response.body.requestId).toBeTruthy();
    });

    it('queues email notification when task creation fails', async () => {
        taskModelMock.create.mockRejectedValue(new Error('Task insert failed'));
        userModelMock.findById.mockReturnValue({
            select: vi.fn().mockResolvedValue({ email: 'john@test.com', name: 'John' })
        });

        const response = await request(app)
            .post('/api/tasks')
            .send({ title: 'Broken task' });

        expect(response.status).toBe(500);
        expect(emailQueueMock.enqueueEmailJob).toHaveBeenCalledWith(expect.objectContaining({
            to: 'john@test.com',
            template: 'task-create-failed'
        }));
    });
});
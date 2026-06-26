import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const proxyquire = require('proxyquire').noCallThru();

const taskModelMock = {
    find: vi.fn(),
    countDocuments: vi.fn()
};

const userModelMock = {
    findById: vi.fn()
};

const emailQueueMock = {
    enqueueEmailJob: vi.fn()
};

const taskController = proxyquire('../controllers/taskController', {
    '../models/Task': taskModelMock,
    '../models/User': userModelMock,
    '../services/emailQueue': emailQueueMock
});

describe('taskController.getTasks', () => {
    let req;
    let res;
    let next;

    beforeEach(() => {
        vi.clearAllMocks();
        req = {
            user: { id: 'user-1' },
            query: {
                page: 2,
                limit: 5,
                sortBy: 'title',
                order: 'asc',
                status: 'Completed',
                search: 'report',
                from: '2026-01-01T00:00:00.000Z',
                to: '2026-12-31T23:59:59.000Z'
            }
        };
        res = { json: vi.fn() };
        next = vi.fn();
    });

    it('applies pagination, sorting, and filters', async () => {
        const tasks = [{ _id: '1', title: 'Weekly report' }];

        const chain = {
            sort: vi.fn(() => chain),
            skip: vi.fn(() => chain),
            limit: vi.fn(() => Promise.resolve(tasks))
        };

        taskModelMock.find.mockReturnValue(chain);
        taskModelMock.countDocuments.mockResolvedValue(12);

        await taskController.getTasks(req, res, next);

        expect(taskModelMock.find).toHaveBeenCalledWith(expect.objectContaining({
            userId: 'user-1',
            status: 'Completed',
            createdAt: {
                $gte: new Date('2026-01-01T00:00:00.000Z'),
                $lte: new Date('2026-12-31T23:59:59.000Z')
            }
        }));
        expect(taskModelMock.find.mock.calls[0][0].$or).toHaveLength(2);
        expect(chain.sort).toHaveBeenCalledWith({ title: 1 });
        expect(chain.skip).toHaveBeenCalledWith(5);
        expect(chain.limit).toHaveBeenCalledWith(5);
        expect(res.json).toHaveBeenCalledWith({
            data: tasks,
            page: 2,
            limit: 5,
            total: 12,
            totalPages: 3
        });
        expect(next).not.toHaveBeenCalled();
    });

    it('passes controller errors to next', async () => {
        const error = new Error('DB failed');
        taskModelMock.find.mockImplementation(() => {
            throw error;
        });

        await taskController.getTasks(req, res, next);

        expect(next).toHaveBeenCalledWith(error);
    });
});
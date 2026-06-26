const { z } = require('zod');

const statusEnum = z.enum(['Pending', 'In Progress', 'Completed']);
const isoDateString = z.string().refine(
    (value) => !Number.isNaN(Date.parse(value)),
    'Invalid date format'
);

exports.createTaskSchema = z.object({
    title: z.string().trim().min(1, 'Title is required').max(120, 'Title is too long'),
    description: z.string().trim().max(1000, 'Description is too long').optional(),
    status: statusEnum.optional(),
    completed: z.boolean().optional()
});

exports.updateTaskSchema = z.object({
    title: z.string().trim().min(1, 'Title is required').max(120, 'Title is too long').optional(),
    description: z.string().trim().max(1000, 'Description is too long').optional(),
    status: statusEnum.optional(),
    completed: z.boolean().optional()
});

exports.taskIdParamSchema = z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid task id')
});

exports.getTasksQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(['createdAt', 'updatedAt', 'title', 'status']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
    status: statusEnum.optional(),
    search: z.string().trim().max(120).optional(),
    from: isoDateString.optional(),
    to: isoDateString.optional()
});
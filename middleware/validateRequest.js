const { ZodError } = require('zod');

const buildValidationError = (zodError) => {
    const details = zodError.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message
    }));

    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = details;
    return error;
};

exports.validateBody = (schema) => (req, res, next) => {
    try {
        req.body = schema.parse(req.body);
        next();
    } catch (error) {
        if (error instanceof ZodError) {
            return next(buildValidationError(error));
        }

        next(error);
    }
};

exports.validateQuery = (schema) => (req, res, next) => {
    try {
        req.query = schema.parse(req.query);
        next();
    } catch (error) {
        if (error instanceof ZodError) {
            return next(buildValidationError(error));
        }

        next(error);
    }
};

exports.validateParams = (schema) => (req, res, next) => {
    try {
        req.params = schema.parse(req.params);
        next();
    } catch (error) {
        if (error instanceof ZodError) {
            return next(buildValidationError(error));
        }

        next(error);
    }
};
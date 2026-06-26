module.exports = (err, req, res, next) => {
    const status = err.status || 500;
    const message = err.msg || err.message || 'Internal Server Error';
    const code = err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

    const payload = {
        code,
        message,
        requestId: req.id
    };

    if (err.details) {
        payload.details = err.details;
    }

    const logPayload = {
        level: 'error',
        requestId: req.id,
        code,
        status,
        message,
        method: req.method,
        path: req.originalUrl
    };

    if (process.env.NODE_ENV !== 'production' && err.stack) {
        logPayload.stack = err.stack;
    }

    console.error(JSON.stringify(logPayload));

    res.status(status).json(payload);
};

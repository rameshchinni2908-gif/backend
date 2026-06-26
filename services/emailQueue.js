const IORedis = require('ioredis');
const { Queue, Worker } = require('bullmq');

const { sendEmail, sendTemplateEmail } = require('./emailService');

const EMAIL_QUEUE_NAME = 'email-notifications';
const EMAIL_DLQ_NAME = 'email-notifications-dlq';

let connection;
let emailQueue;
let deadLetterQueue;
let emailWorker;

const isQueueEnabled = () => Boolean(process.env.REDIS_URL);

const getConnection = () => {
    if (!connection && isQueueEnabled()) {
        connection = new IORedis(process.env.REDIS_URL, {
            maxRetriesPerRequest: null,
            enableReadyCheck: false
        });
    }

    return connection;
};

const getEmailQueue = () => {
    if (!emailQueue && isQueueEnabled()) {
        emailQueue = new Queue(EMAIL_QUEUE_NAME, {
            connection: getConnection(),
            defaultJobOptions: {
                attempts: 3,
                backoff: {
                    type: 'exponential',
                    delay: 5000
                },
                removeOnComplete: {
                    count: 1000
                },
                removeOnFail: false
            }
        });
    }

    return emailQueue;
};

const getDeadLetterQueue = () => {
    if (!deadLetterQueue && isQueueEnabled()) {
        deadLetterQueue = new Queue(EMAIL_DLQ_NAME, {
            connection: getConnection(),
            defaultJobOptions: {
                removeOnComplete: false,
                removeOnFail: false
            }
        });
    }

    return deadLetterQueue;
};

const processEmailJob = async (job) => {
    if (job.data.template) {
        await sendTemplateEmail(job.data);
        return;
    }

    await sendEmail(job.data);
};

const enqueueEmailJob = async (payload) => {
    if (!payload?.to) {
        return null;
    }

    if (!isQueueEnabled()) {
        await processEmailJob({ data: payload });
        return null;
    }

    return getEmailQueue().add('send-email', payload);
};

const startEmailWorker = () => {
    if (!isQueueEnabled() || emailWorker) {
        return emailWorker;
    }

    emailWorker = new Worker(
        EMAIL_QUEUE_NAME,
        processEmailJob,
        {
            connection: getConnection(),
            concurrency: Number(process.env.EMAIL_QUEUE_CONCURRENCY || 5)
        }
    );

    emailWorker.on('failed', async (job, error) => {
        if (!job || job.attemptsMade < (job.opts.attempts || 1)) {
            return;
        }

        try {
            await getDeadLetterQueue().add('dead-letter-email', {
                originalJobId: job.id,
                payload: job.data,
                failedReason: error.message,
                failedAt: new Date().toISOString()
            });
        } catch (deadLetterError) {
            console.error(JSON.stringify({
                level: 'error',
                code: 'EMAIL_DLQ_WRITE_FAILED',
                message: deadLetterError.message
            }));
        }
    });

    return emailWorker;
};

const closeEmailInfrastructure = async () => {
    await Promise.all([
        emailWorker?.close(),
        emailQueue?.close(),
        deadLetterQueue?.close(),
        connection?.quit()
    ].filter(Boolean));

    emailWorker = undefined;
    emailQueue = undefined;
    deadLetterQueue = undefined;
    connection = undefined;
};

module.exports = {
    enqueueEmailJob,
    startEmailWorker,
    closeEmailInfrastructure,
    isQueueEnabled
};
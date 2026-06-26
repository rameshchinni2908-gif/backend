const connectDB = require('./config/db');
const app = require('./app');
const {
    startEmailWorker,
    isQueueEnabled
} = require('./services/emailQueue');

connectDB();

if (isQueueEnabled()) {
    startEmailWorker();
}

app.listen(
    process.env.PORT,
    () => {
        console.log(`Server Running on Port ${process.env.PORT}`);
    }
);
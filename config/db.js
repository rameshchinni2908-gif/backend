const mongoose = require('mongoose');
const dns = require('dns');

const connectDB = async () => {
    const uri = process.env.MONGO_URI;
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await mongoose.connect(uri);

            console.log('MongoDB Connected');
            return;
        } catch (error) {
            const isSrvLookupError = error && (error.syscall === 'querySrv' || /querySrv/.test(error.message || ''));

            if (attempt >= maxAttempts) {
                console.log(error);
                process.exit(1);
            }

            // If SRV lookup was refused, retry once after switching to public DNS resolvers
            if (isSrvLookupError) {
                dns.setServers(['8.8.8.8', '8.8.4.4']);
            }

            // small backoff before retrying
            await new Promise((res) => setTimeout(res, 500 * attempt));
        }
    }
};

module.exports = connectDB;
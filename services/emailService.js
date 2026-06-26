const nodemailer = require('nodemailer');
const path = require('path');
const pug = require('pug');

let transporter;

const getTransporter = () => {
    if (transporter) {
        return transporter;
    }

    const {
        SMTP_HOST,
        SMTP_PORT,
        SMTP_USER,
        SMTP_PASS,
        SMTP_SECURE
    } = process.env;

    if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
        return null;
    }

    transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT),
        secure: SMTP_SECURE === 'true',
        auth: {
            user: SMTP_USER,
            pass: SMTP_PASS
        }
    });

    return transporter;
};

exports.sendEmail = async ({ to, subject, text, html }) => {
    if (!to) {
        return;
    }

    const mailTransporter = getTransporter();

    if (!mailTransporter) {
        console.warn('Email skipped: SMTP environment variables are not configured.');
        return;
    }

    try {
        await mailTransporter.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER,
            to,
            subject,
            text,
            html
        });
    } catch (error) {
        console.error(`Failed to send email to ${to}: ${error.message}`);
    }
};

exports.sendTemplateEmail = async ({
    to,
    subject,
    template,
    templateData = {},
    text
}) => {
    if (!template) {
        return exports.sendEmail({ to, subject, text });
    }

    const templatePath = path.join(__dirname, '..', 'templates', 'emails', `${template}.pug`);

    let html;

    try {
        html = pug.renderFile(templatePath, templateData);
    } catch (error) {
        console.error(`Failed to render email template ${template}: ${error.message}`);
        return exports.sendEmail({ to, subject, text });
    }

    return exports.sendEmail({ to, subject, text, html });
};
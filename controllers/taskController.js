const Task = require('../models/Task');
const User = require('../models/User');
const { enqueueEmailJob } = require('../services/emailQueue');

const normalizeTaskPayload = (payload = {}) => {
  const nextPayload = { ...payload };

  if (typeof nextPayload.completed === 'boolean') {
    nextPayload.status = nextPayload.completed ? 'Completed' : 'Pending';
  } else if (typeof nextPayload.status === 'string') {
    nextPayload.completed = nextPayload.status === 'Completed';
  }

  return nextPayload;
};

exports.createTask =
  async (req, res, next) => {
    try {
      const task =
        await Task.create({
          ...normalizeTaskPayload(req.body),
          createdByIp: req.ip,
          userId: req.user.id
        });

      res.json(task);
    } catch (error) {
      try {
        const user = await User.findById(req.user.id).select('email name');

        await enqueueEmailJob({
          to: user?.email,
          subject: 'Task creation failed',
          template: 'task-create-failed',
          templateData: {
            name: user?.name,
            timestamp: new Date().toISOString(),
            errorMessage: error.message
          },
          text: `A task creation request failed on ${new Date().toISOString()}. Error: ${error.message}`
        });
      } catch (emailError) {
        console.error(`Failed to process task failure notification: ${emailError.message}`);
      }

      next(error);
    }
  };

exports.getTasks =
  async (req, res, next) => {
    try {
      const {
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        order = 'desc',
        status,
        search,
        from,
        to
      } = req.query;

      const query = { userId: req.user.id };

      if (status) {
        query.status = status;
      }

      if (search) {
        query.$or = [
          { title: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } }
        ];
      }

      if (from || to) {
        query.createdAt = {};

        if (from) {
          query.createdAt.$gte = new Date(from);
        }

        if (to) {
          query.createdAt.$lte = new Date(to);
        }
      }

      const pageNumber = Math.max(Number(page), 1);
      const pageSize = Math.max(Number(limit), 1);
      const sortOrder = order === 'asc' ? 1 : -1;

      const [tasks, total] = await Promise.all([
        Task.find(query)
          .sort({ [sortBy]: sortOrder })
          .skip((pageNumber - 1) * pageSize)
          .limit(pageSize),
        Task.countDocuments(query)
      ]);

      res.json({
        data: tasks,
        page: pageNumber,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize)
      });
    } catch (error) {
      next(error);
    }
  };

exports.getTask =
  async (req, res, next) => {
    try {
      const task =
        await Task.findOne({
          _id: req.params.id,
          userId: req.user.id
        });

      if (!task) {
        const error = new Error('Task not found');
        error.status = 404;
        return next(error);
      }

      res.json(task);
    } catch (error) {
      next(error);
    }
  };

exports.updateTask =
  async (req, res, next) => {
    try {
      const task =
        await Task.findOneAndUpdate(
          { _id: req.params.id, userId: req.user.id },
          normalizeTaskPayload(req.body),
          { new: true, runValidators: true }
        );

      if (!task) {
        const error = new Error('Task not found');
        error.status = 404;
        return next(error);
      }

      res.json(task);
    } catch (error) {
      next(error);
    }
  };

exports.deleteTask =
  async (req, res, next) => {
    try {
      const task =
        await Task.findOneAndDelete({
          _id: req.params.id,
          userId: req.user.id
        });

      if (!task) {
        const error = new Error('Task not found');
        error.status = 404;
        return next(error);
      }

      res.json({ msg: 'Task deleted successfully' });
    } catch (error) {
      next(error);
    }
  };

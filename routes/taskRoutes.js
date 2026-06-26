const express = require('express');

const router = express.Router();

const auth = require('../middleware/authMiddleware');
const {
  validateBody,
  validateQuery,
  validateParams
} = require('../middleware/validateRequest');
const {
  createTaskSchema,
  updateTaskSchema,
  taskIdParamSchema,
  getTasksQuerySchema
} = require('../validations/taskValidation');

const {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask
} = require('../controllers/taskController');

const asyncHandler = require('../utils/asyncHandler');

router.post('/', auth, validateBody(createTaskSchema), asyncHandler(createTask));

router.get('/', auth, validateQuery(getTasksQuerySchema), asyncHandler(getTasks));

router.get('/:id', auth, validateParams(taskIdParamSchema), asyncHandler(getTask));

router.put('/:id', auth, validateParams(taskIdParamSchema), validateBody(updateTaskSchema), asyncHandler(updateTask));

router.delete('/:id', auth, validateParams(taskIdParamSchema), asyncHandler(deleteTask));

module.exports = router;
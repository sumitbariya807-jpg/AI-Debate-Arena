import mongoose from 'mongoose';

export function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value) && /^[a-fA-F0-9]{24}$/.test(value);
}

// For use with router.param('id', validateObjectIdParam)
export function validateObjectIdParam(req, res, next, value, name) {
  if (!isValidObjectId(value)) {
    return res.status(400).json({ error: `Invalid ${name || 'id'}` });
  }
  return next();
}

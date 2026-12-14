// Refuses proctored activities for accounts blocked after repeated violations.
// Needs authMiddleware first (resolveSession puts `blocked` on req.user).
export function requireNotBlocked(req, res, next) {
  if (req.user?.blocked) {
    return res.status(403).json({
      error: 'Your account is blocked from interviews, debates and tests after repeated proctoring violations. Please contact an administrator.',
      code: 'PROCTOR_BLOCKED',
    });
  }
  return next();
}

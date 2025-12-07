
// auth/header-auth.js
const cds = require('@sap/cds');

/**
 * CAP will call this middleware for every request as the auth implementation.
 * We set BOTH req.user and cds.context.user to ensure consistency.
 */
module.exports = (req, res, next) => {
  const id = req.headers['x-user'] || 'anonymous';
  const rolesHeader = req.headers['x-roles'] || '';
  const roles = rolesHeader.split(',').map(r => r.trim()).filter(Boolean);
  const department_ID = req.headers['x-department-id'] || null;

  const user = new cds.User({ id, roles, attr: { department_ID } });

  // Auth middlewares should set cds.context.user; CAP uses that for authorization
  // (req.user is also convenient in handlers).
  cds.context.user = user;
  req.user = user;

  next();
};

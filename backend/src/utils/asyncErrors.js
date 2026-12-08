// Express 4 does not catch errors thrown (or promises rejected) inside async route handlers:
// the request would hang and, on modern Node, an unhandled rejection can crash the whole server.
// This tiny patch forwards those errors to the normal error-handling middleware in server.js.
import Layer from "express/lib/router/layer.js";

Layer.prototype.handle_request = function handle(req, res, next) {
  const fn = this.handle;
  if (fn.length > 3) return next(); // error-handling middleware is only used when an error exists
  try {
    const result = fn(req, res, next);
    if (result && typeof result.catch === "function") result.catch(next);
  } catch (err) {
    next(err);
  }
};

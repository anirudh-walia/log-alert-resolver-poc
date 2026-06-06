export function log(level, fields) {
  const entry = {
    level,
    service: "demo-app",
    timestamp: new Date().toISOString(),
    ...fields,
  };
  console.log(JSON.stringify(entry));
}

export function logError(exception, fields = {}) {
  const err = exception instanceof Error ? exception : new Error(String(exception));
  log("ERROR", {
    exception: err.name,
    message: err.message,
    stack: err.stack,
    ...fields,
  });
}

// The Pages bundler stubs node:http, so take the real module from the Workers runtime.
module.exports = process.getBuiltinModule('node:http');

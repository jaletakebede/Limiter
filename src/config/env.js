// Load .env before other modules read process.env, while keeping explicit CLI overrides.
const cliEnv = {
  PORT: process.env.PORT,
  ARCJET_ENV: process.env.ARCJET_ENV,
  ARCJET_KEY: process.env.ARCJET_KEY,
};

try {
  process.loadEnvFile();
} catch {
  // Ignore when .env is absent and env vars are passed via CLI
}

for (const [key, val] of Object.entries(cliEnv)) {
  if (val !== undefined) process.env[key] = val;
}

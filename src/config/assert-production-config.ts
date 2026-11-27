const REQUIRED_IN_PRODUCTION = ['JWT_SECRET', 'ADMIN_PASSWORD'];

export function assertProductionConfig(
  env: Record<string, string | undefined> = process.env,
): void {
  if (env.NODE_ENV !== 'production') {
    return;
  }

  const missing = REQUIRED_IN_PRODUCTION.filter((key) => !env[key]);

  if (missing.length > 0) {
    throw new Error(
      `Refusing to start in production without: ${missing.join(', ')}`,
    );
  }
}

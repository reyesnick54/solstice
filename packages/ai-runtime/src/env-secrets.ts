import { securityErr, securityOk } from '../../security/src/errors.ts';
import { secretRef, type SecretProvider, type SecretReference } from '../../security/src/secrets.ts';
import { SecretValue } from '../../security/src/redaction.ts';

/**
 * Resolves API keys from named process environment variables without storing
 * plaintext in configuration objects.
 */
export class EnvVarSecretProvider implements SecretProvider {
  readonly providerId = 'env-var';
  private readonly env: NodeJS.ProcessEnv;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.env = env;
  }

  resolve(reference: SecretReference) {
    if (reference.provider !== this.providerId) {
      return securityErr('SECRET_UNRESOLVED', `env-var provider cannot resolve '${reference.href}'`);
    }
    const value = this.env[reference.path]?.trim();
    if (!value) {
      return securityErr('SECRET_UNRESOLVED', `environment variable '${reference.path}' is not set`);
    }
    return securityOk(new SecretValue(value));
  }
}

export function secretRefForEnvVar(envVarName: string): SecretReference {
  return secretRef('env-var', envVarName);
}
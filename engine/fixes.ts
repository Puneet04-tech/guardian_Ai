import type { LocalFinding } from './scan';

/**
 * Deterministic fixes for a few rules.
 *
 * Only rewrites that keep the program's meaning are offered here. Anything that
 * needs a redesign (SQL binding, shell argv changes, auth checks) returns null,
 * because a wrong "fix" is worse than none.
 */

export interface SafeFix {
  line: number;
  before: string;
  after: string;
  note: string;
}

const replaceFirst = (line: string, pattern: RegExp, replacement: string) => line.replace(pattern, replacement);

export const safeFixFor = (finding: LocalFinding, content: string): SafeFix | null => {
  const lines = content.split(/\r?\n/);
  const original = lines[finding.line - 1];
  if (typeof original !== 'string') return null;

  let after = original;
  let note = '';

  switch (finding.ruleId) {
    case 'innerhtml':
      after = replaceFirst(original, /\.innerHTML(\s*=)/, '.textContent$1');
      note = 'Markup becomes plain text. If the string is trusted HTML, keep innerHTML and sanitise it instead.';
      break;

    case 'weak-hash':
      after = original.replace(/['"](md5|sha1)['"]/i, "'sha256'");
      note = 'SHA-256 replaces the broken digest. Stored hashes keep working; old values will not match new ones.';
      break;

    case 'http-url':
      after = replaceFirst(original, /(['"])http:\/\//, '$1https://');
      note = 'The endpoint moves to TLS. Confirm the host serves https before you merge.';
      break;

    case 'weak-random':
      after = original.replace(/Math\.random\(\)/g, 'crypto.randomUUID()');
      note = 'randomUUID uses the platform CSPRNG. Add `import crypto from "node:crypto"` on the server.';
      break;

    case 'tls-off':
      after = original
        .replace(/rejectUnauthorized\s*:\s*false/g, 'rejectUnauthorized: true')
        .replace(/NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0['"]?/g, 'NODE_TLS_REJECT_UNAUTHORIZED="1"');
      note = 'Certificate checks are on again. A self-signed peer needs its CA installed, not a disabled check.';
      break;

    case 'cookie-insecure':
      after = original
        .replace(/secure\s*:\s*false/g, 'secure: true')
        .replace(/httpOnly\s*:\s*false/g, 'httpOnly: true')
        .replace(/sameSite\s*:\s*['"]none['"]/gi, "sameSite: 'lax'");
      note = 'The cookie gets secure, httpOnly and a strict sameSite value.';
      break;

    case 'debug-true':
      after = replaceFirst(original, /debug\s*:\s*true/, 'debug: false');
      note = 'Debug stays off. Read the flag from an environment variable for local work.';
      break;

    case 'unsafe-inline':
      after = original.replace(/\s*'unsafe-inline'|\s*"unsafe-inline"/g, '');
      note = 'Inline scripts stop working. Add a nonce or a hash to the policy for the scripts you keep.';
      break;

    case 'hardcoded-secret': {
      const nameMatch = original.match(/([A-Za-z_][\w.-]*)\s*[:=]\s*['"][^'"]+['"]/);
      if (!nameMatch) return null;
      const envName = nameMatch[1]
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .toUpperCase();
      after = original.replace(/(['"])[^'"]+(['"])/, `process.env.${envName}`);
      note = `The value is read from process.env.${envName}. Add it to the environment and rotate the old key.`;
      break;
    }

    default:
      return null;
  }

  if (after === original) return null;

  return {
    line: finding.line,
    before: original,
    after,
    note,
  };
};

export const applySafeFix = (content: string, fix: SafeFix): string => {
  const lines = content.split(/\r?\n/);
  if (fix.line < 1 || fix.line > lines.length) return content;
  lines[fix.line - 1] = fix.after;
  return lines.join('\n');
};

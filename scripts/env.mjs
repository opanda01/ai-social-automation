/** True if the .env text gives KEY a non-empty value (comments do not count). */
export const isSet = (env, key) => new RegExp(`^${key}=[ \\t]*[^\\s#]`, 'm').test(env);

/** Value of KEY in the .env text, or ''. */
export const getEnv = (env, key) => {
  const raw = env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1].trim() ?? '';
  const quoted = raw.match(/^(["'])(.*)\1$/);
  return quoted ? quoted[2] : raw.startsWith('#') ? '' : raw;
};

/** The .env text with KEY set to value (the line is replaced, or added at the end). */
export function setEnv(env, key, value) {
  const clean = String(value).replace(/[\r\n]/g, '').trim();
  const line = `${key}=${/[\s#]/.test(clean) ? `'${clean}'` : clean}`;
  const re = new RegExp(`^${key}=[^\\r\\n]*`, 'm');
  if (re.test(env)) return env.replace(re, () => line);
  return `${env}${env === '' || env.endsWith('\n') ? '' : '\n'}${line}\n`;
}

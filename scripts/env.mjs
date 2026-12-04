/** True if the .env text gives KEY a non-empty value (comments do not count). */
export const isSet = (env, key) => new RegExp(`^${key}=[ \\t]*[^\\s#]`, 'm').test(env);

// The token for GitHub's API (D73): GITHUB_TOKEN, else GH_TOKEN. A script never asks GitHub without one,
// because anonymous requests share 60 an hour for each address, and an office or mobile network shares that
// address with everybody on it: one unauthenticated run once used up the hour of the in-app updaters.
// A local stub on 127.0.0.1 / localhost / ::1 (the tests' KS_GITHUB_API) needs no token.
// No dependencies; needs Node 20+.

/** The token, or null. */
export function githubToken(env = process.env) {
  for (const name of ["GITHUB_TOKEN", "GH_TOKEN"]) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  return null;
}

/** Whether `api` is a server on this computer, which needs no token. */
export function isLoopbackApi(api) {
  try {
    const host = new URL(api).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "::1" || /^127(?:\.\d{1,3}){3}$/.test(host);
  } catch {
    return false;
  }
}

export class MissingGithubToken extends Error {
  constructor(script) {
    super(
      `${script}: no GitHub token. Set GITHUB_TOKEN or GH_TOKEN, for example\n` +
        `  GH_TOKEN="$(gh auth token)" node ${script} …\n` +
        `Anonymous requests are refused here: they use up the hourly limit that the apps' update checks share on this network.`,
    );
    this.name = "MissingGithubToken";
  }
}

/**
 * The token for a script that asks `api`, or throws `MissingGithubToken` before any request.
 * Null only for a loopback stub.
 */
export function requireGithubToken(script, api = "https://api.github.com", env = process.env) {
  const token = githubToken(env);
  if (token || isLoopbackApi(api)) return token;
  throw new MissingGithubToken(script);
}

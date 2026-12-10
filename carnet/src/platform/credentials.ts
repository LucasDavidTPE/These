/**
 * Keeping the connection to the repository safe from a cleared browser: the token lives in
 * localStorage, which « clear browsing data » wipes. The browser's password manager is not wiped
 * by it: once connected, the repository and token are offered to it (« Enregistrer le mot de
 * passe ? »), and a fresh Carnet takes them back in one click. Chromium browsers (Edge, Chrome,
 * Brave) only; elsewhere, the form's autocomplete fields let the manager fill them in.
 */

interface PasswordCredentialLike extends Credential {
  password: string;
}
type PasswordCredentialCtor = new (data: { id: string; password: string; name?: string }) => Credential;

const ctor = (): PasswordCredentialCtor | null => {
  const c = (globalThis as { PasswordCredential?: PasswordCredentialCtor }).PasswordCredential;
  return typeof c === "function" && typeof navigator !== "undefined" && !!navigator.credentials ? c : null;
};

export const canRemember = (): boolean => ctor() !== null;

/** Offers the repository (« owner/repo ») and its token to the password manager. */
export async function remember(repo: string, token: string): Promise<void> {
  const C = ctor();
  if (!C) return;
  try {
    await navigator.credentials.store(new C({ id: repo, password: token, name: "Carnet de thèse" }));
  } catch {
    // Refused, or password saving turned off: nothing else to do.
  }
}

/** The repository and token kept by the password manager (it may ask which one), or null. */
export async function recall(): Promise<{ repo: string; token: string } | null> {
  if (!ctor()) return null;
  try {
    const c = (await navigator.credentials.get({ password: true, mediation: "optional" } as CredentialRequestOptions)) as PasswordCredentialLike | null;
    return c && typeof c.password === "string" && c.password ? { repo: c.id, token: c.password } : null;
  } catch {
    return null;
  }
}

/**
 * Asks the browser not to evict the Carnet's data when the disk is short (granted silently to an
 * installed or often used site). It does not protect against « clear browsing data ».
 */
export async function persistStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // not supported
  }
}

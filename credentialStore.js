// Saves the Matrix login with its access token encrypted by the operating system.
//
// On disk (electron-store's config.json) the record looks like:
//   { homeserverUrl, userId, accessTokenEncrypted: "<base64>" }
// Versions before this one saved { homeserverUrl, userId, accessToken } in plain text.

const KEY = 'matrix_credentials';

function createCredentialStore({ store, safeStorage, platform = process.platform }) {
  // Login that could not be saved safely. It lives here until the app quits.
  let sessionCredentials = null;

  // Only call this after the app is ready: safeStorage does not work earlier.
  function canEncrypt() {
    try {
      if (!safeStorage.isEncryptionAvailable()) return false;
      // Without a keyring, Linux falls back to a password hardcoded in Chromium.
      // Anyone can decrypt that, so treat it as no encryption at all.
      return platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
    } catch (error) {
      console.error('Encryption check failed:', error.message);
      return false;
    }
  }

  function save({ homeserverUrl, accessToken, userId }) {
    let accessTokenEncrypted = null;
    if (canEncrypt()) {
      try {
        accessTokenEncrypted = safeStorage.encryptString(accessToken).toString('base64');
      } catch (error) {
        console.error('Token encryption failed:', error.message);
      }
    }

    if (accessTokenEncrypted) {
      store.set(KEY, { homeserverUrl, userId, accessTokenEncrypted });
      sessionCredentials = null;
    } else {
      sessionCredentials = { homeserverUrl, accessToken, userId };
      store.delete(KEY);
    }
  }

  // Replaces a plain text login left by an older version.
  function migrate() {
    const saved = store.get(KEY);
    if (saved?.accessToken) save(saved);
  }

  function get() {
    if (sessionCredentials) return { ...sessionCredentials };

    const saved = store.get(KEY);
    // Only possible if migrate() could not write to disk
    if (saved?.accessToken) return saved;
    if (!saved?.accessTokenEncrypted) return undefined;
    try {
      const accessToken = safeStorage.decryptString(Buffer.from(saved.accessTokenEncrypted, 'base64'));
      return { homeserverUrl: saved.homeserverUrl, accessToken, userId: saved.userId };
    } catch (error) {
      // Keep the record: a locked keyring may be available on the next launch.
      console.error('Saved Matrix login could not be decrypted:', error.message);
      return undefined;
    }
  }

  function clear() {
    sessionCredentials = null;
    store.delete(KEY);
  }

  function status() {
    return {
      encryptionAvailable: canEncrypt(),
      savedLoginUnreadable: Boolean(store.get(KEY)?.accessTokenEncrypted) && !get(),
    };
  }

  return { save, migrate, get, clear, status };
}

module.exports = { createCredentialStore, CREDENTIALS_KEY: KEY };

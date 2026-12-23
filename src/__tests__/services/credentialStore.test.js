import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createCredentialStore } from "../../../credentialStore";

const LOGIN = {
  homeserverUrl: "https://matrix.org",
  accessToken: "syt_secret_token",
  userId: "@user:matrix.org",
};

function fakeStore(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get: (key) => data[key],
    set: vi.fn((key, value) => {
      data[key] = value;
    }),
    delete: vi.fn((key) => {
      delete data[key];
    }),
  };
}

// Reversible stand-in for the OS encryption, so tests can check what reaches disk
function fakeSafeStorage({ available = true, backend = "gnome_libsecret" } = {}) {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString: (text) =>
      Buffer.from([...text].reverse().join("") + "#enc"),
    decryptString: (buffer) => {
      const text = buffer.toString();
      if (!available || !text.endsWith("#enc")) throw new Error("cannot decrypt");
      return [...text.slice(0, -4)].reverse().join("");
    },
  };
}

function setup({ initial, safeStorage, platform = "linux" } = {}) {
  const store = fakeStore(initial);
  const open = (storage = fakeSafeStorage(safeStorage)) =>
    createCredentialStore({ store, safeStorage: storage, platform });
  return { store, open, credentials: open() };
}

describe("credentialStore", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("never writes the token in plain text and reads it back after a restart", () => {
    const { store, open, credentials } = setup();
    credentials.save(LOGIN);

    expect(JSON.stringify(store.data)).not.toContain(LOGIN.accessToken);
    expect(open().get()).toEqual(LOGIN);
  });

  it("encrypts a plain text login left by an older version", () => {
    const { store, open, credentials } = setup({
      initial: { matrix_credentials: LOGIN },
    });
    credentials.migrate();

    expect(JSON.stringify(store.data)).not.toContain(LOGIN.accessToken);
    expect(open().get()).toEqual(LOGIN);
  });

  it("leaves an already encrypted login alone when migrating", () => {
    const { store, credentials } = setup();
    credentials.save(LOGIN);
    store.set.mockClear();
    credentials.migrate();

    expect(store.set).not.toHaveBeenCalled();
    expect(credentials.get()).toEqual(LOGIN);
  });

  it.each([
    ["Linux has no keyring", { backend: "basic_text" }],
    ["encryption is unavailable", { available: false }],
  ])("keeps the login in memory only when %s", (_, safeStorage) => {
    const { store, open, credentials } = setup({
      safeStorage,
      initial: { matrix_credentials: LOGIN },
    });
    credentials.migrate();

    expect(store.data).toEqual({});
    expect(credentials.get()).toEqual(LOGIN);
    expect(credentials.status().encryptionAvailable).toBe(false);
    expect(open().get()).toBeUndefined();
  });

  it("does not ask for the Linux backend on other systems", () => {
    const safeStorage = fakeSafeStorage();
    delete safeStorage.getSelectedStorageBackend;
    const credentials = createCredentialStore({
      store: fakeStore(),
      safeStorage,
      platform: "darwin",
    });

    expect(credentials.status().encryptionAvailable).toBe(true);
  });

  it("keeps an unreadable login on disk so it works once the keyring is back", () => {
    const { open, credentials } = setup();
    credentials.save(LOGIN);

    const locked = open(fakeSafeStorage({ available: false }));
    locked.migrate();
    expect(locked.get()).toBeUndefined();
    expect(locked.status().savedLoginUnreadable).toBe(true);

    expect(open().get()).toEqual(LOGIN);
  });

  it("still returns an old login if rewriting it fails", () => {
    const { store, credentials } = setup({
      initial: { matrix_credentials: LOGIN },
    });
    store.set.mockImplementation(() => {
      throw new Error("disk full");
    });

    expect(() => credentials.migrate()).toThrow("disk full");
    expect(credentials.get()).toEqual(LOGIN);
  });

  it("forgets both saved and in-memory logins on clear", () => {
    for (const backend of ["gnome_libsecret", "basic_text"]) {
      const { store, credentials } = setup({ safeStorage: { backend } });
      credentials.save(LOGIN);
      credentials.clear();

      expect(store.data).toEqual({});
      expect(credentials.get()).toBeUndefined();
    }
  });
});

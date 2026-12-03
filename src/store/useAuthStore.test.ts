import { beforeEach, describe, expect, it, vi } from "vitest";

const { onAuthStateChangedMock, getDocMock, docMock } = vi.hoisted(() => ({
  onAuthStateChangedMock: vi.fn(),
  getDocMock: vi.fn(),
  docMock: vi.fn(() => "mock-doc-ref"),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: onAuthStateChangedMock,
}));

vi.mock("@firebase/firestore", () => ({
  doc: docMock,
  getDoc: getDocMock,
}));

vi.mock("../services/firebase/firebase", () => ({
  auth: {},
  db: {},
}));

import { initializeAuth, useAuthStore } from "./useAuthStore";

describe("useAuthStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: null, loading: true });
  });

  it("updates user, loading, and clears auth state", () => {
    const store = useAuthStore.getState();

    store.setUser({
      uid: "u1",
      email: "test@example.com",
      displayName: "Rishabh",
    });
    store.setLoading(false);
    expect(useAuthStore.getState().user?.uid).toBe("u1");
    expect(useAuthStore.getState().loading).toBe(false);

    store.clearAuth();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("hydrates user profile from Firestore on auth sign-in", async () => {
    let authCallback: ((user: unknown) => Promise<void> | void) | undefined;
    onAuthStateChangedMock.mockImplementation((_auth, cb) => {
      authCallback = cb;
      return vi.fn();
    });

    getDocMock.mockResolvedValue({
      exists: () => true,
      data: () => ({ city: "New Delhi", whatsappNotifications: true }),
    });

    initializeAuth();
    await authCallback?.({
      uid: "u1",
      email: "test@example.com",
      displayName: "Auth Name",
    });

    expect(useAuthStore.getState().user).toEqual({
      uid: "u1",
      email: "test@example.com",
      displayName: "Auth Name",
      phoneNumber: undefined,
      photoURL: undefined,
      dateOfBirth: undefined,
      city: "New Delhi",
      bio: undefined,
      gender: undefined,
      whatsappNotifications: true,
    });
    expect(useAuthStore.getState().loading).toBe(false);
  });

  it("resets user and stops loading when signed out", async () => {
    let authCallback: ((user: unknown) => Promise<void> | void) | undefined;
    onAuthStateChangedMock.mockImplementation((_auth, cb) => {
      authCallback = cb;
      return vi.fn();
    });

    useAuthStore.setState({
      user: { uid: "u1", email: "test@example.com" },
      loading: true,
    });

    initializeAuth();
    await authCallback?.(null);

    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().loading).toBe(false);
  });
});

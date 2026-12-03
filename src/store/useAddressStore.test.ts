import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Address, AddressInput } from "@/types/address";

const {
  docMock,
  setDocMock,
  onSnapshotMock,
  serverTimestampMock,
  authState,
  authSubscribers,
} = vi.hoisted(() => ({
  docMock: vi.fn(() => "mock-address-doc-ref"),
  setDocMock: vi.fn(),
  onSnapshotMock: vi.fn(),
  serverTimestampMock: vi.fn(() => "mock-timestamp"),
  authState: { user: null as { uid: string } | null },
  authSubscribers: new Set<(state: { user: { uid: string } | null }) => void>(),
}));

vi.mock("firebase/firestore", () => ({
  doc: docMock,
  setDoc: setDocMock,
  onSnapshot: onSnapshotMock,
  serverTimestamp: serverTimestampMock,
}));

vi.mock("../services/firebase/firebase", () => ({
  db: {},
}));

vi.mock("./useAuthStore", () => ({
  useAuthStore: {
    getState: () => authState,
    subscribe: (cb: (state: { user: { uid: string } | null }) => void) => {
      authSubscribers.add(cb);
      return () => authSubscribers.delete(cb);
    },
  },
}));

import {
  initAddressSync,
  selectDefaultAddress,
  useAddressStore,
} from "./useAddressStore";

const makeInput = (overrides: Partial<AddressInput> = {}): AddressInput => ({
  type: "Home",
  name: "Rishabh Jain",
  phone: "9999999999",
  addressLine1: "123 MG Road",
  city: "New Delhi",
  state: "Delhi",
  pincode: "110001",
  ...overrides,
});

const makeAddress = (id: string, isDefault = false): Address => ({
  id,
  ...makeInput({ addressLine1: `${id} MG Road` }),
  isDefault,
});

describe("useAddressStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = { uid: "user-1" };
    authSubscribers.clear();
    setDocMock.mockResolvedValue(undefined);
    useAddressStore.setState({
      addresses: [],
      loading: false,
      error: null,
    });
  });

  it("throws when committing changes while signed out", () => {
    authState.user = null;

    expect(() => useAddressStore.getState().addAddress(makeInput())).toThrow(
      "You must be signed in to manage addresses",
    );
    expect(setDocMock).not.toHaveBeenCalled();
  });

  it("makes the first address default and keeps only one default on add or setDefault", () => {
    const store = useAddressStore.getState();

    const firstId = store.addAddress(makeInput({ type: "Home" }));
    const secondId = store.addAddress(
      makeInput({
        type: "Work",
        addressLine1: "2 Office Lane",
        isDefault: true,
      }),
    );

    const afterAdds = useAddressStore.getState().addresses;
    expect(afterAdds.find((a) => a.id === firstId)?.isDefault).toBe(false);
    expect(afterAdds.find((a) => a.id === secondId)?.isDefault).toBe(true);

    store.setDefault(firstId);
    const afterSetDefault = useAddressStore.getState().addresses;
    expect(afterSetDefault.find((a) => a.id === firstId)?.isDefault).toBe(true);
    expect(afterSetDefault.find((a) => a.id === secondId)?.isDefault).toBe(
      false,
    );
    expect(selectDefaultAddress(useAddressStore.getState())?.id).toBe(firstId);
  });

  it("strips undefined optional fields before writing to Firestore", () => {
    useAddressStore
      .getState()
      .addAddress(makeInput({ addressLine2: undefined, landmark: undefined }));

    expect(setDocMock).toHaveBeenCalledTimes(1);
    const [, payload] = setDocMock.mock.calls[0];
    expect("addressLine2" in payload.addresses[0]).toBe(false);
    expect("landmark" in payload.addresses[0]).toBe(false);
  });

  it("promotes the first remaining address when removing the default address", () => {
    const a1 = makeAddress("a1", true);
    const a2 = makeAddress("a2", false);
    const a3 = makeAddress("a3", false);
    useAddressStore.setState({ addresses: [a1, a2, a3] });

    useAddressStore.getState().removeAddress("a1");

    expect(useAddressStore.getState().addresses).toEqual([
      { ...a2, isDefault: true },
      a3,
    ]);
  });

  it("rolls back optimistic addresses and sets error when Firestore write fails", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const initial = [makeAddress("a1", true)];
    useAddressStore.setState({ addresses: initial, error: null });
    setDocMock.mockRejectedValueOnce(new Error("Write failed"));

    useAddressStore.getState().addAddress(makeInput({ type: "Other" }));

    await Promise.resolve();
    await Promise.resolve();

    expect(useAddressStore.getState().addresses).toEqual(initial);
    expect(useAddressStore.getState().error).toBe("Write failed");
    errSpy.mockRestore();
  });

  it("syncs addresses via onSnapshot and cleans up subscriptions", () => {
    const unsubDoc = vi.fn();
    let snapshotCb:
      | ((snap: { data: () => { addresses?: Address[] } }) => void)
      | undefined;

    onSnapshotMock.mockImplementation((_ref, onNext) => {
      snapshotCb = onNext;
      return unsubDoc;
    });

    const cleanup = initAddressSync();
    expect(useAddressStore.getState().loading).toBe(true);

    const synced = [makeAddress("a1", true)];
    snapshotCb?.({ data: () => ({ addresses: synced }) });

    expect(useAddressStore.getState().addresses).toEqual(synced);
    expect(useAddressStore.getState().loading).toBe(false);

    cleanup();
    expect(unsubDoc).toHaveBeenCalledTimes(1);
  });
});

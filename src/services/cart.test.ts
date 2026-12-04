import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/types/database";

const { docMock, getDocMock, setDocMock } = vi.hoisted(() => ({
  docMock: vi.fn(() => "mock-cart-doc-ref"),
  getDocMock: vi.fn(),
  setDocMock: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  doc: docMock,
  getDoc: getDocMock,
  setDoc: setDocMock,
}));

vi.mock("@/services/firebase/firebase", () => ({
  db: {},
}));

import { fetchUserCart, saveUserCart } from "./cart";

const sampleItems = [
  { product_id: "p-1", quantity: 2 },
] as unknown as CartItem[];

describe("cart service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getDocMock.mockReset();
    setDocMock.mockReset();
  });

  it("returns [] immediately when userId is empty", async () => {
    await expect(fetchUserCart("")).resolves.toEqual([]);
    expect(docMock).not.toHaveBeenCalled();
    expect(getDocMock).not.toHaveBeenCalled();
  });

  it("returns stored items when document exists, or [] when missing or empty", async () => {
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ items: sampleItems }),
    });
    await expect(fetchUserCart("user-1")).resolves.toEqual(sampleItems);

    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({}),
    });
    await expect(fetchUserCart("user-1")).resolves.toEqual([]);

    getDocMock.mockResolvedValueOnce({
      exists: () => false,
      data: () => undefined,
    });
    await expect(fetchUserCart("user-1")).resolves.toEqual([]);
  });

  it("returns [] without throwing when fetch fails", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    getDocMock.mockRejectedValueOnce(new Error("read failed"));

    await expect(fetchUserCart("user-1")).resolves.toEqual([]);
    errSpy.mockRestore();
  });

  it("skips saving when userId is empty and merges items with updatedAt otherwise", async () => {
    await saveUserCart("", sampleItems);
    expect(setDocMock).not.toHaveBeenCalled();

    setDocMock.mockResolvedValueOnce(undefined);
    await saveUserCart("user-1", sampleItems);

    expect(docMock).toHaveBeenCalledWith({}, "user_carts", "user-1");
    expect(setDocMock).toHaveBeenCalledWith(
      "mock-cart-doc-ref",
      expect.objectContaining({
        items: sampleItems,
        updatedAt: expect.any(String),
      }),
      { merge: true },
    );
  });

  it("swallows errors when saving cart fails", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    setDocMock.mockRejectedValueOnce(new Error("write failed"));

    await expect(saveUserCart("user-1", sampleItems)).resolves.toBeUndefined();
    errSpy.mockRestore();
  });
});

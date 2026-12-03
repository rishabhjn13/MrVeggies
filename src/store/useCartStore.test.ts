import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/types/database";

const { fetchUserCartMock, saveUserCartMock } = vi.hoisted(() => ({
  fetchUserCartMock: vi.fn(),
  saveUserCartMock: vi.fn(),
}));

vi.mock("@/lib/cartService", () => ({
  fetchUserCart: fetchUserCartMock,
  saveUserCart: saveUserCartMock,
}));

import { parsePrice, useCartStore } from "./useCartStore";

const sampleItem: CartItem = {
  product_id: "p-1",
  product_name: "Organic Spinach",
  discounted_price: "40",
  actual_price: "50",
  quantity: 2,
  img_link: "/spinach.jpg",
};

describe("parsePrice", () => {
  it("parses numeric strings, currency symbols, and invalid inputs safely", () => {
    expect(parsePrice("₹129.50")).toBe(129.5);
    expect(parsePrice(80)).toBe(80);
    expect(parsePrice("")).toBe(0);
    expect(parsePrice(null)).toBe(0);
    expect(parsePrice("abc")).toBe(0);
  });
});

describe("useCartStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveUserCartMock.mockResolvedValue(undefined);
    useCartStore.setState({
      items: [],
      userId: null,
      isInitialized: false,
      isCartOpen: false,
    });
  });

  it("toggles, opens, and closes the cart drawer", () => {
    const store = useCartStore.getState();

    store.openCart();
    expect(useCartStore.getState().isCartOpen).toBe(true);

    store.toggleCart();
    expect(useCartStore.getState().isCartOpen).toBe(false);

    store.closeCart();
    expect(useCartStore.getState().isCartOpen).toBe(false);
  });

  it("adds new items, increments existing quantities, and calculates total", () => {
    const store = useCartStore.getState();

    store.addItem({
      product_id: "veg-1",
      product_name: "Tomatoes",
      discounted_price: "30",
      actual_price: "40",
      img_link: "/tomato.jpg",
    });
    store.addItem({
      product_id: "veg-1",
      product_name: "Tomatoes",
      discounted_price: "30",
      actual_price: "40",
      img_link: "/tomato.jpg",
    });
    store.addItem({
      product_id: "veg-2",
      product_name: "Potatoes",
      discounted_price: "25",
      actual_price: "30",
      img_link: "/potato.jpg",
    });

    expect(useCartStore.getState().items).toEqual([
      {
        product_id: "veg-1",
        product_name: "Tomatoes",
        discounted_price: "30",
        actual_price: "40",
        quantity: 2,
        img_link: "/tomato.jpg",
      },
      {
        product_id: "veg-2",
        product_name: "Potatoes",
        discounted_price: "25",
        actual_price: "30",
        quantity: 1,
        img_link: "/potato.jpg",
      },
    ]);
    expect(useCartStore.getState().total()).toBe(85);
    expect(saveUserCartMock).not.toHaveBeenCalled();
  });

  it("updates quantity, removes items when quantity is zero or less, and clears cart", () => {
    useCartStore.setState({
      userId: "user-123",
      items: [sampleItem],
    });

    const store = useCartStore.getState();
    store.updateQuantity("p-1", 4);
    expect(useCartStore.getState().items[0].quantity).toBe(4);
    expect(saveUserCartMock).toHaveBeenLastCalledWith("user-123", [
      { ...sampleItem, quantity: 4 },
    ]);

    store.updateQuantity("p-1", 0);
    expect(useCartStore.getState().items).toEqual([]);

    store.addItem(sampleItem);
    store.openCart();
    store.clearCart();
    expect(useCartStore.getState().items).toEqual([]);
    expect(useCartStore.getState().isCartOpen).toBe(false);
    expect(saveUserCartMock).toHaveBeenLastCalledWith("user-123", []);
  });

  it("initializes signed-out and signed-in carts and avoids redundant fetches", async () => {
    await useCartStore.getState().initializeCart(null);
    expect(useCartStore.getState().isInitialized).toBe(true);
    expect(fetchUserCartMock).not.toHaveBeenCalled();

    fetchUserCartMock.mockResolvedValueOnce([sampleItem]);
    await useCartStore.getState().initializeCart("user-1");
    expect(useCartStore.getState().items).toEqual([sampleItem]);
    expect(useCartStore.getState().userId).toBe("user-1");

    // Calling again for the same initialized user should skip re-fetching
    await useCartStore.getState().initializeCart("user-1");
    expect(fetchUserCartMock).toHaveBeenCalledTimes(1);
  });

  it("logs and does not throw when background Firestore sync fails", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    saveUserCartMock.mockRejectedValueOnce(new Error("permission-denied"));
    useCartStore.setState({ userId: "user-1", items: [] });

    useCartStore.getState().removeItem("p-1");
    await Promise.resolve();

    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

import { fetchUserCart, saveUserCart } from "@/lib/cartService";
import { CartItem, ProductSchema } from "@/types/database";
import { create } from "zustand";

type CartAddInput =
  | ProductSchema
  | {
      id?: string;
      product_id: string;
      product_name: string;
      discounted_price: string | number;
      actual_price: string | number;
      img_link?: string;
    };

interface CartStore {
  items: CartItem[];
  userId: string | null;
  isInitialized: boolean;
  isCartOpen: boolean;

  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;

  initializeCart: (userId: string | null) => Promise<void>;
  addItem: (product: CartAddInput) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  total: () => number;
}

export const parsePrice = (
  value: string | number | null | undefined,
): number => {
  const cleaned = String(value ?? "").replace(/[^0-9.]/g, "");
  const parsed = cleaned ? Number(cleaned) : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
};

function persistCart(userId: string | null, items: CartItem[]) {
  if (!userId) return;
  void saveUserCart(userId, items).catch((err) => {
    console.error("[Cart] Failed to sync cart to Firestore:", err);
  });
}

export const useCartStore = create<CartStore>()((set, get) => ({
  items: [],
  userId: null,
  isInitialized: false,
  isCartOpen: false,

  openCart: () => set({ isCartOpen: true }),
  closeCart: () => set({ isCartOpen: false }),
  toggleCart: () => set((state) => ({ isCartOpen: !state.isCartOpen })),

  initializeCart: async (userId) => {
    if (!userId) {
      set({ items: [], userId: null, isInitialized: true });
      return;
    }

    if (get().userId === userId && get().isInitialized) return;

    const remoteItems = await fetchUserCart(userId);
    // Only apply if userId hasn't changed while fetching
    if (get().userId === userId || !get().userId) {
      set({ items: remoteItems, userId, isInitialized: true });
    }
  },

  addItem: (product) => {
    const { items, userId } = get();
    const productId = ("id" in product && product.id) || product.product_id;
    const existingItem = items.find((item) => item.product_id === productId);

    const updatedItems: CartItem[] = existingItem
      ? items.map((item) =>
          item.product_id === productId
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        )
      : [
          ...items,
          {
            product_id: productId,
            product_name: product.product_name,
            discounted_price: String(product.discounted_price),
            actual_price: String(product.actual_price),
            quantity: 1,
            img_link: product.img_link ?? "",
          },
        ];

    set({ items: updatedItems });
    persistCart(userId, updatedItems);
  },

  removeItem: (productId) => {
    const { items, userId } = get();
    const updatedItems = items.filter((item) => item.product_id !== productId);
    set({ items: updatedItems });
    persistCart(userId, updatedItems);
  },

  updateQuantity: (productId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }

    const { items, userId } = get();
    const updatedItems = items.map((item) =>
      item.product_id === productId ? { ...item, quantity } : item,
    );
    set({ items: updatedItems });
    persistCart(userId, updatedItems);
  },

  clearCart: () => {
    const { userId } = get();
    set({ items: [], isCartOpen: false });
    persistCart(userId, []);
  },

  total: () =>
    get().items.reduce(
      (sum, item) => sum + parsePrice(item.discounted_price) * item.quantity,
      0,
    ),
}));

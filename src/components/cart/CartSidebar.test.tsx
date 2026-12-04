// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/types/cart";
import CartSidebar from "./CartSidebar";

type CartStoreItem = CartItem & { quantity: number };

let mockItems: CartStoreItem[] = [];
const mockRemoveItem = vi.fn();
const mockUpdateQuantity = vi.fn();
const mockTotal = vi.fn(() => 0);
const mockPush = vi.fn();

vi.mock("next/link", () => ({
    default: ({
        children,
        href,
        ...rest
    }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        push: mockPush,
    }),
}));

vi.mock("@/store/useCartStore", () => ({
    parsePrice: (value: string | number) => {
        const cleaned = String(value).replace(/[^0-9.]/g, "");
        return cleaned ? Number(cleaned) : 0;
    },
    useCartStore: (
        selector: (state: {
            items: CartStoreItem[];
            removeItem: typeof mockRemoveItem;
            updateQuantity: typeof mockUpdateQuantity;
            total: typeof mockTotal;
        }) => unknown,
    ) =>
        selector({
            items: mockItems,
            removeItem: mockRemoveItem,
            updateQuantity: mockUpdateQuantity,
            total: mockTotal,
        }),
}));

const sampleItems: CartStoreItem[] = [
    {
        product_id: "veg-1",
        product_name: "Desi Tomatoes",
        discounted_price: "₹60",
        actual_price: "₹80",
        quantity: 2,
        img_link: "https://example.com/tomatoes.jpg",
    },
    {
        product_id: "veg-2",
        product_name: "Fresh Coriander",
        discounted_price: "₹20",
        actual_price: "₹25",
        quantity: 1,
    },
];

describe("CartSidebar", () => {
    beforeEach(() => {
        mockItems = [];
        mockRemoveItem.mockClear();
        mockUpdateQuantity.mockClear();
        mockTotal.mockReset();
        mockTotal.mockReturnValue(0);
        mockPush.mockClear();
    });

    afterEach(() => {
        cleanup();
        document.body.style.overflow = "";
    });

    it("renders empty cart state and closes via Browse Products link", () => {
        const onClose = vi.fn();
        render(<CartSidebar isOpen={true} onClose={onClose} />);
        const view = within(document.body);

        expect(view.getByText("(0 items)")).toBeInTheDocument();
        expect(view.getByText("Your cart is empty")).toBeInTheDocument();
        expect(view.queryByText("Proceed to Checkout")).not.toBeInTheDocument();

        const browseLink = view.getByRole("link", { name: /browse products/i });
        expect(browseLink).toHaveAttribute("href", "/search");
        fireEvent.click(browseLink);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("renders cart items, image fallback, and delivery fee below ₹499 threshold", () => {
        mockItems = sampleItems;
        mockTotal.mockReturnValue(200);

        render(<CartSidebar isOpen={true} onClose={vi.fn()} />);
        const view = within(document.body);

        expect(view.getByText("(2 items)")).toBeInTheDocument();
        expect(view.getByText("Desi Tomatoes")).toBeInTheDocument();
        expect(view.getByText("Fresh Coriander")).toBeInTheDocument();

        const img = view.getByRole("img", { name: "Desi Tomatoes" });
        expect(img).toHaveAttribute("src", "https://example.com/tomatoes.jpg");
        fireEvent.error(img);
        expect(
            view.queryByRole("img", { name: "Desi Tomatoes" }),
        ).not.toBeInTheDocument();

        expect(view.getByText("₹200.00")).toBeInTheDocument();
        expect(view.getByText("₹29")).toBeInTheDocument();
        expect(view.getByText("₹229.00")).toBeInTheDocument();
        expect(
            view.getByText("Add ₹299 more for free delivery"),
        ).toBeInTheDocument();
    });

    it("shows FREE delivery when subtotal is ₹499 or above", () => {
        mockItems = [sampleItems[0]];
        mockTotal.mockReturnValue(499);

        render(<CartSidebar isOpen={true} onClose={vi.fn()} />);
        const view = within(document.body);

        expect(view.getByText("FREE")).toBeInTheDocument();
        const amounts = view.getAllByText("₹499.00");
        expect(amounts).toHaveLength(2);
        amounts.forEach((el) => expect(el).toBeInTheDocument());
        expect(
            view.queryByText(/more for free delivery/i),
        ).not.toBeInTheDocument();
    });

    it("handles quantity stepper, remove item, and checkout navigation", () => {
        mockItems = [
            {
                product_id: "veg-1",
                product_name: "Desi Tomatoes",
                discounted_price: "₹60",
                actual_price: "₹80",
                quantity: 1,
            },
        ];
        mockTotal.mockReturnValue(60);
        const onClose = vi.fn();

        render(<CartSidebar isOpen={true} onClose={onClose} />);
        const view = within(document.body);

        const decBtn = view.getByRole("button", { name: "Decrease quantity" });
        const incBtn = view.getByRole("button", { name: "Increase quantity" });
        expect(decBtn).toBeDisabled();

        fireEvent.click(incBtn);
        expect(mockUpdateQuantity).toHaveBeenCalledWith("veg-1", 2);

        fireEvent.click(view.getByRole("button", { name: "Remove" }));
        expect(mockRemoveItem).toHaveBeenCalledWith("veg-1");

        fireEvent.click(
            view.getByRole("button", { name: /proceed to checkout/i }),
        );
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith("/checkout");
    });

    it("locks scroll when open, closes on Escape or close button, and restores scroll", () => {
        const onClose = vi.fn();
        const { unmount } = render(<CartSidebar isOpen={true} onClose={onClose} />);
        const view = within(document.body);

        expect(document.body.style.overflow).toBe("hidden");

        fireEvent.click(view.getByRole("button", { name: "Close cart" }));
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(document, { key: "Escape" });
        expect(onClose).toHaveBeenCalledTimes(2);

        unmount();
        expect(document.body.style.overflow).toBe("");
    });
});
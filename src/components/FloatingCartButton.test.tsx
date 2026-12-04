// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/types/cart";
import FloatingCartButton from "./FloatingCartButton";

const mockOpenCart = vi.fn();
let mockItems: CartItem[] = [];

vi.mock("@/store/useCartStore", () => ({
    useCartStore: () => ({
        openCart: mockOpenCart,
        items: mockItems,
    }),
}));

describe("FloatingCartButton", () => {
    beforeEach(() => {
        mockItems = [];
        mockOpenCart.mockClear();
    });

    afterEach(() => {
        cleanup();
    });

    it("renders button without badge when cart is empty and opens cart on click", () => {
        const { container } = render(<FloatingCartButton />);
        const view = within(container);

        const btn = view.getByRole("button", { name: "Open Cart" });
        expect(btn).toBeInTheDocument();
        expect(btn.querySelectorAll("span").length).toBe(0);

        fireEvent.click(btn);
        expect(mockOpenCart).toHaveBeenCalledTimes(1);
    });

    it("renders item count badge and caps display at 99+ above 99 items", () => {
        const sampleItem: CartItem = {
            product_id: "veg-1",
            product_name: "Fresh Carrots",
            discounted_price: "₹40",
            actual_price: "₹50",
            quantity: 1,
        };

        mockItems = [sampleItem, { ...sampleItem, product_id: "veg-2" }];
        const { container, rerender } = render(<FloatingCartButton />);
        let view = within(container);

        expect(view.getByText("2")).toBeInTheDocument();

        mockItems = Array.from({ length: 100 }, (_, i) => ({
            ...sampleItem,
            product_id: `veg-${i}`,
        }));
        rerender(<FloatingCartButton />);
        view = within(container);

        expect(view.getByText("99+")).toBeInTheDocument();
    });
});
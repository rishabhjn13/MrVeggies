// @vitest-environment jsdom
import React from "react";
import { act, fireEvent, render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CartItem } from "@/types/cart";
import Navbar from "./Navbar";

type MockUser = {
    displayName?: string | null;
    photoURL?: string | null;
} | null;

let mockUser: MockUser = null;
let mockCartItems: CartItem[] = [];
let mockIsCartOpen = false;
const mockOpenCart = vi.fn(() => {
    mockIsCartOpen = true;
});
const mockCloseCart = vi.fn(() => {
    mockIsCartOpen = false;
});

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

vi.mock("next/image", () => ({
    default: ({
        src,
        alt,
        width,
        height,
        className,
    }: {
        src: string;
        alt: string;
        width?: number;
        height?: number;
        className?: string;
    }) => (
        <span
            data-testid="next-image"
            data-src={src}
            data-alt={alt}
            data-width={width}
            data-height={height}
            className={className}
        />
    ),
}));

vi.mock("../cart/CartSidebar", () => ({
    default: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
        isOpen ? (
            <div data-testid="cart-sidebar">
                <button type="button" onClick={onClose}>
                    Close cart
                </button>
            </div>
        ) : null,
}));

vi.mock("@/store/useAuthStore", () => ({
    useAuthStore: (selector: (state: { user: MockUser }) => unknown) =>
        selector({ user: mockUser }),
}));

vi.mock("@/store/useCartStore", () => ({
    useCartStore: () => ({
        items: mockCartItems,
        isCartOpen: mockIsCartOpen,
        openCart: mockOpenCart,
        closeCart: mockCloseCart,
    }),
}));

describe("Navbar", () => {
    const getCurrentPositionMock = vi.fn();
    const fetchMock = vi.fn();

    beforeEach(() => {
        mockUser = null;
        mockCartItems = [];
        mockIsCartOpen = false;
        mockOpenCart.mockClear();
        mockCloseCart.mockClear();
        getCurrentPositionMock.mockReset();
        fetchMock.mockReset();

        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: { getCurrentPosition: getCurrentPositionMock },
        });

        vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        document.body.style.overflow = "";
    });

    it("renders guest actions, nav links, and resolves reverse-geocoded address", async () => {
        getCurrentPositionMock.mockImplementation((success) => {
            success({ coords: { latitude: 28.688, longitude: 77.14 } });
        });

        fetchMock.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                address: {
                    suburb: "Pitampura",
                    city: "Delhi",
                    state: "Delhi",
                    postcode: "110034",
                },
            }),
        });

        render(<Navbar />);

        expect(
            screen.getByRole("link", { name: /mrveggies home/i }),
        ).toHaveAttribute("href", "/");
        expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute(
            "href",
            "/auth/login",
        );
        expect(screen.getByRole("link", { name: /order now/i })).toHaveAttribute(
            "href",
            "/search",
        );
        expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute(
            "href",
            "#categories",
        );
        expect(screen.getByRole("link", { name: "Offers" })).toHaveAttribute(
            "href",
            "#deals",
        );
        expect(
            screen.getByRole("link", { name: "How it works" }),
        ).toHaveAttribute("href", "#how-it-works");

        await waitFor(() => {
            expect(
                screen.getAllByText("Pitampura, Delhi, Delhi, 110034").length,
            ).toBeGreaterThan(0);
        });
    });

    it("handles geolocation denial gracefully", async () => {
        getCurrentPositionMock.mockImplementation((_success, error) => {
            error?.({ code: 1 });
        });

        render(<Navbar />);

        await waitFor(() => {
            expect(
                screen.getAllByText("Location access denied").length,
            ).toBeGreaterThan(0);
        });
    });

    it("renders authenticated user profile, cart badge count, and opens cart sidebar", () => {
        mockUser = {
            displayName: "Rishabh Jain",
            photoURL: "https://example.com/avatar.png",
        };
        mockCartItems = [
            {
                product_id: "tomato-1",
                product_name: "Fresh Tomato",
                discounted_price: "₹40",
                actual_price: "₹50",
                quantity: 2,
            },
            {
                product_id: "spinach-1",
                product_name: "Palak Spinach",
                discounted_price: "₹30",
                actual_price: "₹35",
                quantity: 3,
            },
        ];
        getCurrentPositionMock.mockImplementation(() => { });

        const { container } = render(<Navbar />);
        const view = within(container);

        expect(view.getByText("Rishabh")).toBeInTheDocument();
        expect(view.getByRole("link", { name: /rishabh/i })).toHaveAttribute(
            "href",
            "/dashboard",
        );
        const badges = view.getAllByText("5");
        expect(badges).toHaveLength(2);
        badges.forEach((badge) => expect(badge).toBeInTheDocument());

        fireEvent.click(view.getByRole("button", { name: /cart, 5 items/i }));
        expect(mockOpenCart).toHaveBeenCalledTimes(1);
    });

    it("toggles mobile drawer, locks body scroll, and closes on outside click", () => {
        getCurrentPositionMock.mockImplementation(() => { });

        const { container } = render(<Navbar />);
        const view = within(container);

        const toggleBtn = view.getByRole("button", { name: /open menu/i });
        expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
        expect(document.body.style.overflow).toBe("");

        fireEvent.click(toggleBtn);
        expect(view.getByRole("button", { name: /close menu/i })).toHaveAttribute(
            "aria-expanded",
            "true",
        );
        expect(document.body.style.overflow).toBe("hidden");

        act(() => {
            fireEvent.mouseDown(document.body);
        });

        expect(view.getByRole("button", { name: /open menu/i })).toHaveAttribute(
            "aria-expanded",
            "false",
        );
        expect(document.body.style.overflow).toBe("");
    });

    it("toggles mobile drawer, locks body scroll, and closes on outside click", () => {
        getCurrentPositionMock.mockImplementation(() => { });

        render(<Navbar />);

        const toggleBtn = screen.getByRole("button", { name: /open menu/i });
        expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
        expect(document.body.style.overflow).toBe("");

        fireEvent.click(toggleBtn);
        expect(
            screen.getByRole("button", { name: /close menu/i }),
        ).toHaveAttribute("aria-expanded", "true");
        expect(document.body.style.overflow).toBe("hidden");

        act(() => {
            fireEvent.mouseDown(document.body);
        });

        expect(screen.getByRole("button", { name: /open menu/i })).toHaveAttribute(
            "aria-expanded",
            "false",
        );
        expect(document.body.style.overflow).toBe("");
    });
});
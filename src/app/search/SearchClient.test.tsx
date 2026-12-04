// @vitest-environment jsdom
import React from "react";
import {
    cleanup,
    fireEvent,
    render,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductSchema } from "@/types/cart";
import SearchClient from "./SearchClient";

const { mockFetchAllProducts, mockReplace } = vi.hoisted(() => ({
    mockFetchAllProducts: vi.fn(),
    mockReplace: vi.fn(),
}));

let mockQueryParam = "";

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        replace: mockReplace,
    }),
    useSearchParams: () =>
        new URLSearchParams(mockQueryParam ? `q=${mockQueryParam}` : ""),
}));

vi.mock("@/services/firebase/firestore", () => ({
    fetchAllProducts: mockFetchAllProducts,
}));

vi.mock("@/utils/helpers", async () => {
    const actual = await vi.importActual<typeof import("@/utils/helpers")>(
        "@/utils/helpers",
    );
    return {
        ...actual,
        getPrice: (p: ProductSchema) => actual.parseNumber(p.discounted_price),
        getRating: (p: ProductSchema) => {
            const rating = actual.parseNumber(p.rating);
            return Number.isNaN(rating) ? 0 : rating;
        },
        getTopCategory: (category: string) => category?.split("|")[0]?.trim() ?? "",
        formatCategory: (category: string) =>
            category
                .replace(/([a-z])([A-Z])/g, "$1 $2")
                .replace(/\s*&\s*/g, " & "),
    };
});

vi.mock("@/components/layout/Navbar", () => ({
    default: () => <div data-testid="navbar" />,
}));

vi.mock("../../components/ui/LoadingSpinner", () => ({
    default: () => <div data-testid="loading-spinner" />,
}));

vi.mock("react-hot-toast", () => ({
    Toaster: () => null,
}));

vi.mock("../../components/product/ProductCard", () => ({
    default: ({
        product,
        onOpen,
    }: {
        product: ProductSchema;
        onOpen: (product: ProductSchema) => void;
    }) => (
        <div data-testid="product-card">
            <span>{product.product_name}</span>
            <button type="button" onClick={() => onOpen(product)}>
                Inspect {product.product_name}
            </button>
        </div>
    ),
}));

vi.mock("../../components/product/ProductDetailModal", () => ({
    default: ({
        product,
        onClose,
    }: {
        product: ProductSchema | null;
        onClose: () => void;
    }) =>
        product ? (
            <div role="dialog" aria-label={product.product_name}>
                <button type="button" onClick={onClose}>
                    Close modal
                </button>
            </div>
        ) : null,
}));

const makeProduct = (overrides: Partial<ProductSchema>): ProductSchema => ({
    id: overrides.id ?? "id-1",
    product_id: overrides.product_id ?? "p-1",
    product_name: overrides.product_name ?? "Fresh Tomato",
    category: overrides.category ?? "Produce|Vegetables",
    discounted_price: overrides.discounted_price ?? "₹50",
    actual_price: overrides.actual_price ?? "₹70",
    discount_percentage: overrides.discount_percentage ?? "29%",
    rating: overrides.rating ?? "4.5",
    rating_count: overrides.rating_count ?? "120",
    about_product: overrides.about_product ?? "Farm fresh",
    img_link: overrides.img_link ?? "https://example.com/1.jpg",
    product_link: overrides.product_link ?? "https://example.com/p/1",
    user_id: overrides.user_id ?? "u1",
    user_name: overrides.user_name ?? "User One",
    review_id: overrides.review_id ?? "r1",
    review_title: overrides.review_title ?? "Good",
    review_content: overrides.review_content ?? "Nice quality",
    ...overrides,
});

const sampleProducts: ProductSchema[] = [
    makeProduct({
        id: "1",
        product_id: "p-tomato",
        product_name: "Organic Tomatoes",
        category: "Produce|Vegetables",
        discounted_price: "₹40",
        rating: "4.8",
    }),
    makeProduct({
        id: "2",
        product_id: "p-banana",
        product_name: "Robusta Bananas",
        category: "Produce|Fruits",
        discounted_price: "₹60",
        rating: "4.1",
    }),
    makeProduct({
        id: "3",
        product_id: "p-milk",
        product_name: "Toned Milk",
        category: "Dairy|Milk",
        discounted_price: "₹55",
        rating: "3.4",
    }),
];

describe("SearchClient", () => {
    beforeEach(() => {
        mockQueryParam = "";
        mockFetchAllProducts.mockReset();
        mockReplace.mockClear();
    });

    afterEach(() => {
        cleanup();
    });

    it("shows loading spinner initially and renders fetched products with category filters", async () => {
        let resolveProducts!: (value: ProductSchema[]) => void;
        mockFetchAllProducts.mockReturnValueOnce(
            new Promise<ProductSchema[]>((resolve) => {
                resolveProducts = resolve;
            }),
        );

        const { container } = render(<SearchClient />);
        const view = within(container);

        expect(view.getByTestId("loading-spinner")).toBeInTheDocument();

        resolveProducts(sampleProducts);

        await waitFor(() => {
            expect(view.queryByTestId("loading-spinner")).not.toBeInTheDocument();
        });

        expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();
        expect(view.getByText("Robusta Bananas")).toBeInTheDocument();
        expect(view.getByText("Toned Milk")).toBeInTheDocument();

        const sidebar = view.getByLabelText("Filters");
        fireEvent.click(within(sidebar).getByRole("button", { name: /dairy/i }));

        expect(view.getByText("Toned Milk")).toBeInTheDocument();
        expect(view.queryByText("Organic Tomatoes")).not.toBeInTheDocument();
        expect(view.queryByText("Robusta Bananas")).not.toBeInTheDocument();
    });

    it("searches, sorts, and resets filters with Clear all", async () => {
        mockFetchAllProducts.mockResolvedValueOnce(sampleProducts);

        const { container } = render(<SearchClient />);
        const view = within(container);

        await waitFor(() => {
            expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();
        });

        const searchInput = view.getByRole("searchbox", {
            name: /search products/i,
        });
        fireEvent.change(searchInput, { target: { value: "Tomatoes" } });
        fireEvent.click(view.getByRole("button", { name: "Search" }));

        expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();
        expect(view.queryByText("Robusta Bananas")).not.toBeInTheDocument();
        expect(mockReplace).toHaveBeenCalledWith("?q=Tomatoes", { scroll: false });

        // Clearing search input restores full pool
        fireEvent.change(searchInput, { target: { value: "" } });
        expect(view.getByText("Robusta Bananas")).toBeInTheDocument();

        // Apply min price filter and Clear all
        fireEvent.change(view.getByLabelText("Minimum price"), {
            target: { value: "58" },
        });
        expect(view.getByText("Robusta Bananas")).toBeInTheDocument();
        expect(view.queryByText("Organic Tomatoes")).not.toBeInTheDocument();

        fireEvent.click(view.getByRole("button", { name: "Clear all" }));
        expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();
        expect(view.getByText("Toned Milk")).toBeInTheDocument();
    });

    it("handles no matching results and opens/closes product detail modal", async () => {
        mockFetchAllProducts.mockResolvedValueOnce(sampleProducts);

        const { container } = render(<SearchClient />);
        const view = within(container);

        await waitFor(() => {
            expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();
        });

        fireEvent.change(view.getByLabelText("Minimum price"), {
            target: { value: "999" },
        });
        expect(view.getByText("No products found")).toBeInTheDocument();

        fireEvent.click(view.getByRole("button", { name: "Clear all filters" }));
        expect(view.getByText("Organic Tomatoes")).toBeInTheDocument();

        fireEvent.click(
            view.getByRole("button", { name: "Inspect Organic Tomatoes" }),
        );
        expect(
            view.getByRole("dialog", { name: "Organic Tomatoes" }),
        ).toBeInTheDocument();

        fireEvent.click(view.getByRole("button", { name: "Close modal" }));
        expect(
            view.queryByRole("dialog", { name: "Organic Tomatoes" }),
        ).not.toBeInTheDocument();
    });

    it("handles fetchAllProducts rejection without crashing", async () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { });
        mockFetchAllProducts.mockRejectedValueOnce(new Error("Network error"));

        const { container } = render(<SearchClient />);
        const view = within(container);

        await waitFor(() => {
            expect(view.queryByTestId("loading-spinner")).not.toBeInTheDocument();
        });

        expect(view.getByText("No products found")).toBeInTheDocument();
        errorSpy.mockRestore();
    });
});
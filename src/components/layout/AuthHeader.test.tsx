// @vitest-environment jsdom
import React from "react";
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthHeader from "./AuthHeader";

let mockPathname: string | null = "/auth/login";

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
    usePathname: () => mockPathname,
}));

describe("AuthHeader", () => {
    beforeEach(() => {
        mockPathname = "/auth/login";
    });

    afterEach(() => {
        cleanup();
    });

    it("renders login mode by default and links to signup", () => {
        const { container } = render(<AuthHeader />);
        const view = within(container);

        expect(
            view.getByRole("link", { name: /mrveggies home/i }),
        ).toHaveAttribute("href", "/");
        expect(view.getByText(/don't have an account\?/i)).toBeInTheDocument();
        expect(view.getByRole("link", { name: /sign up/i })).toHaveAttribute(
            "href",
            "/auth/signup",
        );
    });

    it("infers register mode when pathname starts with /auth/signup", () => {
        mockPathname = "/auth/signup";
        const { container } = render(<AuthHeader />);
        const view = within(container);

        expect(view.getByText(/already have an account\?/i)).toBeInTheDocument();
        expect(view.getByRole("link", { name: /log in/i })).toHaveAttribute(
            "href",
            "/auth/login",
        );
    });

    it("lets explicit variant prop override the current pathname", () => {
        mockPathname = "/auth/signup";
        const { container, rerender } = render(<AuthHeader variant="login" />);
        let view = within(container);

        expect(view.getByText(/don't have an account\?/i)).toBeInTheDocument();
        expect(view.getByRole("link", { name: /sign up/i })).toHaveAttribute(
            "href",
            "/auth/signup",
        );

        mockPathname = "/auth/login";
        rerender(<AuthHeader variant="register" />);
        view = within(container);

        expect(view.getByText(/already have an account\?/i)).toBeInTheDocument();
        expect(view.getByRole("link", { name: /log in/i })).toHaveAttribute(
            "href",
            "/auth/login",
        );
    });
});
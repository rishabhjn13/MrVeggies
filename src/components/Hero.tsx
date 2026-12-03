'use client';

import React, { useState } from "react";
import styles from "./Hero.module.css";
import { useRouter } from "next/navigation";

const Hero: React.FC = () => {
    const [searchQuery, setSearchQuery] = useState("");

    const router = useRouter();
    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
        }
    };

    return (
        <section className={styles.hero}>
            {/* ── Left: Copy ── */}
            <div className={styles.left}>
                <div className={styles.badge}>
                    <span className={styles.badgeDot} />
                    Delivering in 10 minutes
                </div>

                <h1 className={styles.heading}>
                    Groceries at<br />
                    your door, <em className={styles.headingEm}>instantly.</em>
                </h1>

                <p className={styles.subheading}>
                    Fresh produce, daily essentials, and household items — delivered
                    before you finish making your coffee.
                </p>

                <form className={styles.searchBar} onSubmit={handleSearch}>
                    <span className={styles.searchIcon}>🔍</span>
                    <input
                        type="text"
                        placeholder="Search for milk, eggs, veggies…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                        aria-label="Search products"
                    />
                    <button type="submit" className={styles.searchBtn}>
                        Search
                    </button>
                </form>

                <div className={styles.stats}>
                    {[
                        { num: "10 min", label: "Avg delivery" },
                        { num: "5,000+", label: "Products" },
                        { num: "2M+", label: "Happy users" },
                    ].map((s) => (
                        <div key={s.label} className={styles.stat}>
                            <span className={styles.statNum}>{s.num}</span>
                            <span className={styles.statLabel}>{s.label}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Right: Visual ── */}
            <div className={styles.right} aria-hidden="true"></div>
        </section>
    );
};

export default Hero;
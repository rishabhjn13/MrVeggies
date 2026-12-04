import AppBanner from "@/components/layout/AppBanner";
import CategoryStrip from "@/components/Category";
import DealsSection from "@/components/product/DealsSection";
import FloatingCartButton from "@/components/FloatingCartButton";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import Navbar from "@/components/layout/Navbar";

export default function HomeClient() {

    return (
        <>
            <Navbar />
            <main>
                <FloatingCartButton />
                <Hero />
                <CategoryStrip />
                <DealsSection />
                <HowItWorks />
                <AppBanner />
            </main>

            <Footer />
        </>
    );
}
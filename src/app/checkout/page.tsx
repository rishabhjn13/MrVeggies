import type { Metadata } from 'next';
import CheckoutClient from './CheckoutClient';

export const metadata: Metadata = {
    title: 'Checkout | MrVeggies',
    description: 'Choose your delivery address, apply offers, and complete your order on MrVeggies.',
};

export default function CheckoutPage() {
    return <CheckoutClient />;
}
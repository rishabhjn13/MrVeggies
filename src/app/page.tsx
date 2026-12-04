import type { Metadata } from 'next';
import HomeClient from './HomeClient';

export const metadata: Metadata = {
  title: 'MrVeggies - Fresh Groceries & Quick Commerce',
  description: 'Browse fresh vegetables, fruits, and daily products delivered in minutes.',
  openGraph: {
    title: 'MrVeggies - Fresh Groceries & Quick Commerce',
    type: 'website',
    images: '', // To be filled later
    description: 'Browse fresh vegetables, fruits, and daily products delivered in minutes.',
    siteName: 'MrVeggies'
  }, 
};
export default function Page() {
  return <HomeClient />;
}
import { ConvexApp } from "@/components/ConvexApp";
import { DemoApp } from "@/components/DemoApp";
const isConfigured = Boolean(
  process.env.NEXT_PUBLIC_CONVEX_URL &&
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);

export default function Home() {
  return (
    <main>
      <header className="hero">
        <h1>LendLoop</h1>
        <p className="tagline">Borrow what you need. Lend what you don&apos;t.</p>
      </header>
      {isConfigured ? <ConvexApp /> : <DemoApp />}
    </main>
  );
}

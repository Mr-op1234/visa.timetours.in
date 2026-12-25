import Link from "next/link";

const TABS = [
  ["/agency", "Applications"],
  ["/agency/clients", "Clients"],
] as const;

/** Switches between the agency's two lists. */
export function AgencyTabs({ current }: { current: (typeof TABS)[number][0] }) {
  return (
    <nav
      aria-label="Agency"
      className="flex gap-6 border-b border-slate-200 px-6 lg:px-10"
    >
      {TABS.map(([href, title]) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className={`-mb-px border-b-2 py-3 font-medium ${
            href === current
              ? "border-teal-800 text-teal-900"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          {title}
        </Link>
      ))}
    </nav>
  );
}

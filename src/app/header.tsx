import Link from "next/link";
import { signOut } from "./login/actions";

export function Header({ email, home = "/" }: { email: string; home?: "/" | "/agency" }) {
  return (
    <header className="flex items-center justify-between gap-4 bg-teal-950 px-6 py-4 text-teal-50 lg:px-10">
      <Link href={home} className="font-semibold whitespace-nowrap">
        Time Tours
      </Link>
      <div className="flex min-w-0 items-center gap-4">
        <p className="hidden truncate text-sm text-teal-100 sm:block">{email}</p>
        <form action={signOut}>
          <button className="cursor-pointer rounded-md border border-teal-50/40 px-4 py-1.5 text-sm whitespace-nowrap hover:bg-teal-900">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "@/components/link";
import type { Row } from "@/lib/public-law";

const match = (rows: Row[], q: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? rows.filter((r) => words.every((w) => `${r.title} ${r.name}`.toLowerCase().includes(w))) : rows;
};

function Rows({ rows, year = true }: { rows: Row[]; year?: boolean }) {
  return (
    <ol className="divide-y border-y">
      {rows.map((r) => (
        <li key={r.slug}>
          <Link
            href={`/library/${r.slug}`}
            className="flex items-baseline justify-between gap-6 px-1 py-3 hover:bg-accent"
          >
            <span className="text-[15px] leading-snug">{r.title}</span>
            <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
              {year ? r.name : r.name.replace(/\s*\(1956 ed\.\)/, "")}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

const box =
  "h-12 w-full max-w-[560px] rounded-lg border bg-card px-4 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** A listing that narrows as the reader types (the rows came with the page: no request). */
export function FilterList({ rows, placeholder, year }: { rows: Row[]; placeholder: string; year?: boolean }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => match(rows, q), [rows, q]);
  return (
    <>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={box}
      />
      <div className="mt-6">
        {shown.length ? (
          <Rows rows={shown} year={year} />
        ) : (
          <p className="text-muted-foreground">No law here has that in its title.</p>
        )}
      </div>
    </>
  );
}

/** The front page's search across every kind: results only once the reader types. */
export function FindAny({ rows, children }: { rows: Row[]; children: React.ReactNode }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => (q.trim() ? match(rows, q).slice(0, 100) : []), [rows, q]);
  return (
    <>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find a law by its title: arbitration, 11 of 1995, Civil Procedure"
        aria-label="Find a law by its title"
        className={`mt-8 ${box}`}
      />
      {q.trim() ? (
        <div className="mt-6">
          <p className="mb-3 text-sm text-muted-foreground">
            {shown.length ? `${shown.length}${shown.length === 100 ? "+" : ""} found` : "No law has that in its title."}
          </p>
          <Rows rows={shown} />
        </div>
      ) : (
        children
      )}
    </>
  );
}

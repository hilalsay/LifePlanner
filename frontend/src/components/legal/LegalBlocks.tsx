import type { Block } from "@/lib/legal/types";
import { Linked } from "./Linked";

/** Paragraphs, lists and tables of a legal text. On phones each table row becomes a labelled block. */
export function LegalBlocks({ body, newTab }: { body: Block[]; newTab?: boolean }) {
  return (
    <>
      {body.map((b, i) => {
        if (typeof b === "string") return <p key={i} className="max-w-[68ch]"><Linked text={b} newTab={newTab} /></p>;
        if ("list" in b) {
          return (
            <ul key={i} className="max-w-[68ch] list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
              {b.list.map((x) => <li key={x}><Linked text={x} newTab={newTab} /></li>)}
            </ul>
          );
        }
        return (
          <table key={i} className="block w-full rounded-xl border bg-card text-[0.94em] leading-normal md:table md:border-separate md:border-spacing-0">
            <thead className="sr-only md:not-sr-only md:table-header-group">
              <tr>{b.head.map((h) => <th key={h} scope="col" className="p-3 text-left font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="block md:table-row-group">
              {b.rows.map((row) => (
                <tr key={row[0]} className="block space-y-2 border-t p-4 first:border-t-0 md:table-row">
                  {row.map((cell, c) => (
                    <td key={b.head[c]} className={`block align-top [overflow-wrap:anywhere] md:table-cell md:border-t md:p-3 ${c === 0 ? "font-medium" : ""}`}>
                      <span aria-hidden className="block text-xs font-medium text-muted-foreground md:hidden">{b.head[c]}</span>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </>
  );
}

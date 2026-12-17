import { Link } from "react-router-dom";
import { splitLinks } from "@/lib/legal/links";

const style = "font-medium text-primary underline underline-offset-2 hover:no-underline";

/** Text with [links](/in-it). `newTab` keeps a window that is open above the page. */
export function Linked({ text, newTab }: { text: string; newTab?: boolean }) {
  return (
    <>
      {splitLinks(text).map((p, i) =>
        !p.href ? p.text
          : p.href.startsWith("/") && !newTab ? <Link key={i} to={p.href} className={style}>{p.text}</Link>
          : <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className={style}>{p.text}</a>,
      )}
    </>
  );
}

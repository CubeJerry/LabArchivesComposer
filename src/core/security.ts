import DOMPurify from "dompurify";
export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
export function safeUrl(s = "", image = false) {
  try {
    const u = new URL(s);
    return (
      ["https:", "http:"].includes(u.protocol) ||
      (image && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(s))
    );
  } catch {
    return s.startsWith("#");
  }
}
export function isLabArchives(s: string) {
  try {
    const u = new URL(s);
    return (
      /(^|\.)labarchives\.com$/i.test(u.hostname) &&
      u.pathname.startsWith("/doc/view/")
    );
  } catch {
    return false;
  }
}
export function inferKind(s: string): "image" | "document" | "link" {
  if (isLabArchives(s)) return "document";
  try {
    if (/\.(png|jpg|jpeg|gif|webp|svg|avif)$/i.test(new URL(s).pathname))
      return "image";
  } catch {}
  return "link";
}
export function sanitize(html: string, rich = false): string {
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: rich
      ? { html: true }
      : { html: true, svg: true, svgFilters: false },
    ADD_TAGS: rich ? [] : ["iframe"],
    ADD_ATTR: ["target", "loading", "frameborder", "allowfullscreen"],
    FORBID_TAGS: [
      "script",
      "style",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "object",
      "embed",
      "link",
      "meta",
      "base",
    ],
    FORBID_ATTR: ["srcdoc", "srcset"],
  });
  const d = new DOMParser().parseFromString(
    "<body>" + clean + "</body>",
    "text/html",
  );
  for (const el of d.body.querySelectorAll("*")) {
    for (const a of [...el.attributes]) {
      if (
        /^on/i.test(a.name) ||
        a.name === "contenteditable" ||
        /^data-react|^data-v-|^ng-/.test(a.name)
      )
        el.removeAttribute(a.name);
      if (
        ["src", "href", "xlink:href"].includes(a.name) &&
        !safeUrl(a.value, a.name === "src" && el.tagName === "IMG")
      )
        el.removeAttribute(a.name);
      if (a.name === "style") {
        const h = el as HTMLElement;
        for (const p of Array.from(
          { length: h.style.length },
          (_, i) => h.style[i],
        ))
          if (
            /url\s*\(|expression\s*\(|@import|behavior|javascript/i.test(
              h.style.getPropertyValue(p),
            ) ||
            ["position", "z-index"].includes(p)
          )
            h.style.removeProperty(p);
      }
    }
    if (el.tagName === "A") {
      el.setAttribute("rel", "noopener noreferrer");
      el.setAttribute("target", "_blank");
    }
  }
  return d.body.innerHTML;
}
export function flatten(html: string): string {
  return html
    .replace(
      /(<pre\b[^>]*>)([\s\S]*?)(<\/pre>)/gi,
      (_, a, b, c) => a + b.replace(/\r?\n/g, "&#10;") + c,
    )
    .replace(/\r?\n/g, " ")
    .replace(
      /(<\/(?:span|strong|b|em|i|a|sup|sub|code|u)>)[ \t]+(?=<)/gi,
      "$1&#32;",
    )
    .replace(/>\s+</g, "><")
    .trim();
}
export function readable(html: string) {
  return html
    .replace(
      /(<\/?(?:div|table|thead|tbody|tr|td|th|h[1-6]|p|figure|figcaption|svg|ul|ol|li)\b[^>]*>)/g,
      "\n$1",
    )
    .trim();
}

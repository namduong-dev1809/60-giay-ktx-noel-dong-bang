type Props = Record<string, string | number | boolean | ((e: Event) => void)>;

/** Tạo phần tử. Chữ luôn đi qua textContent nên content không chèn được HTML. */
export function el(tag: string, props: Props = {}, ...children: (Node | string)[]): HTMLElement {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "function") n.addEventListener(k, v);
    else if (typeof v === "boolean") n.toggleAttribute(k, v);
    else n.setAttribute(k, String(v));
  }
  n.append(...children);
  return n;
}

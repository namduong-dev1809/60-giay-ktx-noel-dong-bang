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

/** Màn đen hiện một dòng chữ rồi mờ dần và tự gỡ. Chỉ là hình, nội dung thật nằm ở màn bên dưới. */
export const curtain = (text: string, kind = ""): HTMLElement =>
  el("div", { class: `dawn ${kind}`, "aria-hidden": "true", animationend: (e) => (e.currentTarget as HTMLElement).remove() }, text);

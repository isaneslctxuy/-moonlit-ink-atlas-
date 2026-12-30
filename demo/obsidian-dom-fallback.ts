/**
 * Lightweight Obsidian DOM helpers for the standalone browser demo.
 * The plugin uses createEl / setCssProps; this file supplies the same APIs
 * when the page is not running inside Obsidian.
 */
import type {} from "obsidian";

function applyDomInfo(el: HTMLElement, o?: DomElementInfo | string): void {
  if (!o) return;
  if (typeof o === "string") {
    el.className = o;
    return;
  }
  if (o.cls) {
    el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
  }
  if (o.text !== undefined) {
    if (typeof o.text === "string") el.textContent = o.text;
    else {
      el.textContent = "";
      el.appendChild(o.text);
    }
  }
  if (o.attr) {
    for (const [key, value] of Object.entries(o.attr)) {
      if (value === null || value === false) el.removeAttribute(key);
      else el.setAttribute(key, String(value));
    }
  }
  if (o.title !== undefined) el.title = o.title;
  if (o.value !== undefined && "value" in el) {
    (el as HTMLInputElement | HTMLOptionElement | HTMLSelectElement).value = o.value;
  }
  if (o.type !== undefined && "type" in el) {
    (el as HTMLInputElement).type = o.type;
  }
  if (o.placeholder !== undefined && "placeholder" in el) {
    (el as HTMLInputElement).placeholder = o.placeholder;
  }
  if (o.href !== undefined && "href" in el) {
    (el as HTMLAnchorElement).href = o.href;
  }
  if (o.parent) {
    if (o.prepend) o.parent.insertBefore(el, o.parent.firstChild);
    else o.parent.appendChild(el);
  }
}

function demoCreateEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  o?: DomElementInfo | string,
  callback?: (el: HTMLElementTagNameMap[K]) => void
): HTMLElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/1999/xhtml", tag) as HTMLElementTagNameMap[K];
  applyDomInfo(el, o);
  callback?.(el);
  return el;
}

if (typeof window !== "undefined") {
  const globalScope = window as Window & {
    createEl?: typeof demoCreateEl;
  };

  if (typeof globalScope.createEl !== "function") {
    globalScope.createEl = demoCreateEl;
  }
}

if (typeof HTMLElement.prototype.createEl !== "function") {
  HTMLElement.prototype.createEl = function <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    o?: DomElementInfo | string,
    callback?: (el: HTMLElementTagNameMap[K]) => void
  ): HTMLElementTagNameMap[K] {
    const el = demoCreateEl(tag, o, callback);
    this.appendChild(el);
    return el;
  };
}

if (typeof HTMLElement.prototype.setCssProps !== "function") {
  HTMLElement.prototype.setCssProps = function (props: Record<string, string>): void {
    for (const [key, value] of Object.entries(props)) {
      this.style.setProperty(key, value);
    }
  };
}

if (typeof HTMLElement.prototype.setCssStyles !== "function") {
  HTMLElement.prototype.setCssStyles = function (styles: Partial<CSSStyleDeclaration>): void {
    Object.assign(this.style, styles);
  };
}

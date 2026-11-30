const ACTION_ATTRIBUTES = ['data-nav', 'data-action', 'data-review', 'data-storage', 'data-rule', 'data-batch', 'data-model-mode'];

/** Keep a logical target instead of a DOM node that render() is about to replace. */
export function captureFocus(document) {
  const element = document.activeElement;
  if (!element || element.tagName === 'BODY') return null;
  if (element.id) return {id: element.id};
  const attribute = ACTION_ATTRIBUTES.find(name => element.hasAttribute(name));
  if (!attribute) return null;
  return {attribute, value: element.getAttribute(attribute), tag: element.tagName,
    variant: ['bbox', 'detection'].find(name => element.classList.contains(name))};
}

export function restoreFocus(target, document) {
  if (!target) return false;
  const element = target.id ? document.getElementById(target.id) :
    [...document.querySelectorAll(`[${target.attribute}]`)].find(element =>
      element.tagName === target.tag && element.getAttribute(target.attribute) === target.value &&
      (!target.variant || element.classList.contains(target.variant)));
  if (!element || element.disabled || element.closest('[hidden],.hidden')) return false;
  element.focus({preventScroll: true});
  return document.activeElement === element;
}

export function focusPageHeading(document) {
  const heading = document.querySelector('#page-content h1');
  if (heading) { heading.tabIndex = -1; heading.focus({preventScroll: true}); }
}

/** Async work must not take focus away from somewhere the user moved it. */
export function restoreIdleFocus(target, document) {
  if (document.activeElement && document.activeElement.tagName !== 'BODY') return false;
  return restoreFocus(target, document);
}

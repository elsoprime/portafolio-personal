/** Link text for a URL: no protocol and no trailing slash (https://github.com/x/ → github.com/x). */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

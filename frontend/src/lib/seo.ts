/**
 * Keeps the page's title, description and indexing rule in step with the language and the page.
 * The static index.html carries the Arabic defaults; this switches them when the visitor uses English.
 */
export function setPageMeta({ title, description, noindex = false }: { title: string; description?: string; noindex?: boolean }) {
  document.title = title
  if (description) setMeta('name', 'description', description)
  // Share links (/ABC23) are private and short-lived: tell search engines never to keep them
  if (noindex) setMeta('name', 'robots', 'noindex, nofollow')
  else document.head.querySelector('meta[name="robots"]')?.remove()
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attr, key)
    document.head.append(tag)
  }
  tag.content = content
}

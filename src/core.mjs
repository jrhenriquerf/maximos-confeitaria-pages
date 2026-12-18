export function catalogPath(collection, homeCatalog = 'natal') { return collection === homeCatalog ? '/' : collection === 'natal' ? '/natal/' : '/catalogo/'; }
export const money = cents => cents == null ? 'Preço a consultar' : (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const availability = { consultar: 'Disponibilidade a consultar', encomenda: 'Sob encomenda', pronta: 'Pronta entrega', indisponivel: 'Indisponível' };
export function selection(product, variantId = '') {
  const variant = product.variants.find(v => v.id === variantId);
  if (product.variants.length && !variant) return null;
  return { product, variant, price: variant ? variant.priceCents : product.priceCents, image: variant?.image || product.image };
}
export function restoreCart(raw, products) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  for (const storedRow of raw.slice(0, 100)) {
    // Preserva as escolhas da versão que agrupava Branco e Kinder como variações.
    const row = storedRow?.id === 'brownie-pote' && ['branco', 'kinder'].includes(storedRow.variantId)
      ? { ...storedRow, id: storedRow.variantId === 'kinder' ? 'brownie-pote-kinder' : 'brownie-pote', variantId: '' }
      : storedRow;
    const p = products.find(p => p.id === row?.id && p.active && p.availability !== 'indisponivel');
    if (!p || !selection(p, row.variantId || '') || !Number.isInteger(row.quantity) || row.quantity < 1) continue;
    const variantId = row.variantId || '';
    const old = result.find(r => r.id === p.id && r.variantId === variantId);
    if (old) old.quantity = Math.min(99, old.quantity + row.quantity);
    else result.push({ id: p.id, variantId, quantity: Math.min(99, row.quantity) });
  }
  return result;
}
export function orderSummary(cart, products) {
  const rows = restoreCart(cart, products).map(row => ({ ...row, ...selection(products.find(p => p.id === row.id), row.variantId) }));
  return { rows, total: rows.reduce((s, r) => s + (r.price ?? 0) * r.quantity, 0), pending: rows.some(r => r.price == null) };
}
export function earliestPickupDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const part = type => Number(parts.find(entry => entry.type === type).value);
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day') + 3)).toISOString().slice(0, 10);
}

export function orderMessage(cart, products, note = '', showPrices = true, pickupDate = '') {
  const { rows, total, pending } = orderSummary(cart, products);
  return ['Olá! Vim pelo catálogo da Maximos Confeitaria e gostaria de fazer uma encomenda.', '', 'Meu pedido:', ...rows.map(r => `- ${r.quantity}x ${r.product.name}${r.product.collection === 'natal' ? ' (Natal)' : ''}${r.variant ? ` — ${r.variant.name}` : ''}${showPrices ? ` — ${r.price == null ? 'valor a consultar' : `${money(r.price)} por unidade · ${money(r.price * r.quantity)}`}` : ''}`), '', ...(showPrices ? [`Total estimado: ${pending ? 'a confirmar (há itens sem preço definido)' : money(total)}`] : ['Gostaria de consultar os valores dos itens selecionados.']), ...(showPrices && pending && total ? [`Subtotal dos itens com preço: ${money(total)}`] : []), ...(pickupDate ? ['', 'Data desejada para retirada: ' + pickupDate.split('-').reverse().join('/')] : []), ...(note.trim() ? ['', `Observações: ${note.trim().slice(0, 500)}`] : []), '', 'A encomenda depende de confirmação de disponibilidade e valores. Gostaria de combinar a entrega ou retirada.'].join('\n');
}
export function whatsappUrl(number, message) {
  if (!/^[1-9]\d{9,14}$/.test(number || '')) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
export const illustrativeImageLabel = 'Imagem meramente ilustrativa';
export function catalogProducts(products, showPrices, collection) {
  const grid = items => `<div class="products">${items.map(product => productCard(product, showPrices)).join('')}</div>`;
  if (collection !== 'natal') return grid(products);
  const desserts = products.filter(product => product.category !== 'Lembrancinhas');
  const gifts = products.filter(product => product.category === 'Lembrancinhas');
  return [['sobremesas-inteiras', 'Sobremesas inteiras', desserts], ['lembrancinhas', 'Lembrancinhas', gifts]]
    .filter(([, , items]) => items.length)
    .map(([id, title, items]) => `<section class="catalog-group" aria-labelledby="${id}"><h2 id="${id}">${title}</h2>${grid(items)}</section>`)
    .join('');
}

export function productCard(p, showPrices = true) {
  const hasVariantPrices = p.variants.length > 0 && p.priceCents != null && p.variants.every(v => v.priceCents === p.priceCents);
  const cardPrice = showPrices && (!p.variants.length || hasVariantPrices) ? money(p.priceCents) : null;
  const cardLabel = cardPrice ?? (p.variants.length ? 'Escolher sabor' : 'Adicionar à sacola');
  return `<article class="product-card"><a class="product-photo ${p.image ? '' : `photo-pending${p.collection === 'natal' ? ' christmas-placeholder' : ''}`}" href="/produtos/${escape(p.id)}/" data-product="${escape(p.id)}">${p.image ? `<img src="/images/${escape(p.image)}" alt="${escape(p.name)}" width="960" height="1440" loading="lazy" decoding="async">` : '<img src="/images/mini-transparent.webp" alt="" loading="lazy"><span>Fotografia em breve</span>'}${p.featured && !p.illustrative ? '<span class="photo-label">Seleção Maximos</span>' : ''}${p.image && (p.illustrative || p.gallery?.some(photo => photo.illustrative)) ? `<span class="photo-label illustrative-label" ${p.illustrative ? '' : 'hidden'}>${illustrativeImageLabel}</span>` : ''}<span class="photo-open" aria-hidden="true">↗</span></a><div class="product-body"><p class="eyebrow">${escape(p.category)}${p.variants.length ? ` <span>· ${p.variants.length} sabores</span>` : ''}</p><h3><a href="/produtos/${escape(p.id)}/" data-product="${escape(p.id)}">${escape(p.name)}</a></h3><p class="description">${escape(p.description)}</p><p class="stock">${availability[p.availability]}</p><div class="product-bottom"><span>${cardLabel}</span><button class="add-circle" data-${p.variants.length ? 'product' : 'add'}="${escape(p.id)}" aria-label="${p.variants.length ? 'Escolher sabor de' : 'Adicionar'} ${escape(p.name)}" ${p.availability === 'indisponivel' ? 'disabled' : ''}>+</button></div></div></article>`;
}

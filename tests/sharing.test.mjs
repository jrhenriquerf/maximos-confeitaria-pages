import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

test('prévia usa URL pública estável, imagem JPEG e metadados presentes no HTML', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  execFileSync(process.execPath, ['scripts/build.mjs'], {
    cwd: root,
    env: { ...process.env, PUBLIC_SITE_URL: '', CF_PAGES_URL: 'https://preview.example.invalid' },
    stdio: 'pipe'
  });
  const html = await readFile(new URL('../dist/catalogo/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('property="og:url" content="https://maximos-confeitaria-catalogo.pages.dev/catalogo/"'));
  assert.ok(html.includes('content="https://maximos-confeitaria-catalogo.pages.dev/images/compartilhar-catalogo-v2.jpg"'));
  assert.ok(html.includes('property="og:image:type" content="image/jpeg"'));
  assert.ok(html.includes('property="og:image:width" content="1200"'));
  assert.ok(html.includes('property="og:image:height" content="630"'));
  assert.ok(!html.includes('preview.example.invalid'));
  assert.ok(!/__OG_|__TITLE__|__DESCRIPTION__/.test(html));
  const image = await readFile(new URL('../dist/images/compartilhar-catalogo-v2.jpg', import.meta.url));
  assert.deepEqual([...image.subarray(0, 3)], [255, 216, 255]);
  const product = await readFile(new URL('../dist/produtos/brownie-pote-kinder/index.html', import.meta.url), 'utf8');
  assert.ok(product.includes('Brownie no Pote com Kinder Bueno | Maximos Confeitaria'));
  assert.ok(product.includes('content="https://maximos-confeitaria-catalogo.pages.dev/images/brownie-kinder.webp"'));
  const natal = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  const payload = text => JSON.parse(text.match(/<script id="catalog-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(payload(natal).collection, 'natal');
  assert.equal(payload(html).collection, 'tradicional');
  assert.deepEqual(payload(natal).products, payload(html).products);
  assert.equal((natal.match(/<article class="product-card">/g) || []).length, 14);
  assert.ok(natal.includes('12 a 15 pedaços'));
  assert.ok(!payload(natal).products.some(product => ['natal-pave-morango', 'natal-cookie', 'natal-limao-bis'].includes(product.id)));
  assert.equal(payload(natal).settings.showPrices, true);
  const christmasPrices = Object.fromEntries(payload(natal).products
    .filter(product => product.collection === 'natal' && product.priceCents !== null)
    .map(product => [product.id, product.priceCents]));
  assert.deepEqual(christmasPrices, {
    'natal-morango': 25000,
    'natal-ganache': 20000,
    'natal-maracuja': 20000,
    'natal-uva': 25000,
    'natal-cheesecake-raffaello': 25000,
    'natal-manteiga-escocesa': 15000,
    'tortinha-manteiga-escocesa': 1000,
    'natal-ferreiro': 25000,
    'natal-pet-four-choco-100': 1590,
    'natal-pet-four-baunilha-100': 1390,
    'natal-pet-four-choco-50': 700,
    'natal-pet-four-baunilha-50': 800,
    'natal-cookie-nutella': 1890,
    'natal-cookie-kinder': 1890
  });
  assert.equal((html.match(/<article class="product-card">/g) || []).length, 13);
  for (const [id, cover] of [
    ['cookie-recheado', 'cookie-recheado-capa.webp'],
    ['torta-manteiga-escocesa', 'torta-manteiga-escocesa-capa-pica-pau.webp'],
    ['torta-morango', 'torta-morango-capa-fatia-v2.webp']
  ]) {
    assert.ok(html.includes(`href="/produtos/${id}/"`));
    assert.ok(!natal.includes(`href="/produtos/${id}/"`));
    const detail = await readFile(new URL(`../dist/produtos/${id}/index.html`, import.meta.url), 'utf8');
    assert.equal(payload(detail).collection, 'tradicional');
    assert.ok(detail.includes(`/images/${cover}"`));
  }
  const traditionalProducts = payload(html).products;
  const mini = traditionalProducts.find(product => product.id === 'tortinha-manteiga-escocesa');
  assert.equal(mini.collection, 'natal');
  assert.equal(mini.category, 'Lembrancinhas');
  assert.equal(mini.illustrative, false);
  assert.ok(natal.includes('href="/produtos/tortinha-manteiga-escocesa/"'));
  assert.ok(!html.includes('href="/produtos/tortinha-manteiga-escocesa/"'));
  const traditionalWhole = traditionalProducts.find(product => product.id === 'torta-manteiga-escocesa');
  assert.equal(traditionalWhole.collection, 'tradicional');
  assert.equal(traditionalWhole.gallery[0].image, 'natal-torta-manteiga-escocesa-pica-pau.webp');
  const miniDetail = await readFile(new URL('../dist/produtos/tortinha-manteiga-escocesa/index.html', import.meta.url), 'utf8');
  assert.equal(payload(miniDetail).collection, 'natal');
  const cookie = traditionalProducts.find(product => product.id === 'cookie-recheado');
  assert.equal(cookie.priceCents, null);
  assert.equal(cookie.illustrative, false);
  assert.equal(cookie.gallery[0].image, 'cookie-recheado-foto.webp');
  assert.equal(cookie.gallery[0].illustrative, false);
  assert.equal(cookie.video.file, 'cookie-recheado-abrindo.mp4');
  assert.equal(cookie.video.showFirst, true);
  await access(new URL('../dist/videos/cookie-recheado-abrindo.mp4', import.meta.url));
  assert.deepEqual(cookie.variants.map(({ name, priceCents }) => [name, priceCents]), [
    ['Nutella', null],
    ['Kinder Bueno', null]
  ]);
  const cookieCard = html.split('<article class="product-card">').find(card => card.startsWith('<a ') && card.split('</article>')[0].includes('data-product="cookie-recheado"'));
  assert.match(cookieCard.split('</article>')[0], /Escolher sabor/);
  assert.doesNotMatch(cookieCard.split('</article>')[0], /R\$/);
  const natalCards = natal.split('<div id="products">')[1].split('<noscript>')[0];
  assert.ok(!natalCards.includes('brownie-supreme'));
  const cheesecake = payload(natal).products.find(p => p.id === 'natal-cheesecake-raffaello');
  assert.equal(cheesecake.illustrative, true);
  assert.equal(cheesecake.gallery[0].illustrative, true);
  await access(new URL('../dist/produtos/natal-cheesecake-raffaello/index.html', import.meta.url));
  assert.ok(natal.includes('href="/catalogo/"'));
  assert.ok(html.includes('href="/catalogo/" aria-current="page"'));
  assert.ok(!/__BODY_CLASS__|__FILTERS__|__COLLECTION_SWITCH__/.test(natal));
  await access(new URL('../dist/produtos/natal-manteiga-escocesa/index.html', import.meta.url));
  const natalDetail = await readFile(new URL('../dist/produtos/natal-manteiga-escocesa/index.html', import.meta.url), 'utf8');
  assert.equal(payload(natalDetail).collection, 'natal');
  const whole = payload(natalDetail).products.find(product => product.id === 'natal-manteiga-escocesa');
  assert.equal(whole.image, 'natal-torta-manteiga-escocesa-pica-pau.webp');
  assert.equal(whole.illustrative, false);
  await access(new URL('../dist/avaliar/index.html', import.meta.url));
  await access(new URL('../dist/natal/index.html', import.meta.url));
  const sitemap = await readFile(new URL('../dist/sitemap.xml', import.meta.url), 'utf8');
  assert.ok(sitemap.includes('/catalogo/'));
  assert.ok(sitemap.includes('/produtos/natal-manteiga-escocesa/'));
});

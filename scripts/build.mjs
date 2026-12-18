import { mkdir, readFile, writeFile, cp, access, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { escape, catalogProducts, catalogPath } from '../src/core.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
if (dirname(dist) !== root || !dist.endsWith('dist')) throw new Error('Diretório de saída fora do módulo.');
const source = JSON.parse(await readFile(resolve(root, 'data/catalog.json'), 'utf8'));
const christmas = JSON.parse(await readFile(resolve(root, 'data/natal.json'), 'utf8'));
const fail = message => { throw new Error(`Catálogo inválido: ${message}`); };
const text = (value, max, label) => typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value : fail(label);
const price = value => value === null || (Number.isSafeInteger(value) && value >= 0 && value <= 10000000) ? value : fail('preço em centavos');
const slug = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80 ? value : fail('identificador');
const image = async value => {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^[a-z0-9-]+\.(webp|png|jpg)$/.test(value)) fail('nome de imagem');
  await access(resolve(root, 'public/images', value)); return value;
};
const seen = new Set();
if (!Array.isArray(source.products) || !Array.isArray(christmas.products)) fail('lista de produtos');
const products = [];
for (const p of [...source.products, ...christmas.products.map(p => ({ ...p, collection: 'natal' }))]) {
  if (typeof p.active !== 'boolean') fail('status ativo');
  if (!p.active) continue;
  const id = slug(p.id); if (seen.has(id)) fail('produto duplicado'); seen.add(id);
  if (!['consultar', 'encomenda', 'pronta', 'indisponivel'].includes(p.availability)) fail('disponibilidade');
  if (!Array.isArray(p.variants)) fail('variações');
  const ids = new Set(); const variants = [];
  for (const v of p.variants) {
    const vid = slug(v.id); if (ids.has(vid)) fail('variação duplicada'); ids.add(vid);
    variants.push({ id: vid, name: text(v.name, 120, 'nome da variação'), image: await image(v.image ?? null), priceCents: price(v.priceCents) });
  }
  // Projeção explícita: campos internos nunca são copiados ao frontend.
  const collection = p.collection || 'tradicional';
  if (!['natal', 'tradicional'].includes(collection)) fail('coleção');
  const gallery = [];
  for (const photo of p.gallery ?? []) {
    const filename = await image(photo.image);
    if (!filename) fail('imagem da galeria');
    gallery.push({ image: filename, alt: text(photo.alt, 160, 'descrição da imagem'), illustrative: photo.illustrative === true });
  }
  let video = null;
  if (p.video) {
    if (!/^[a-z0-9-]+\.mp4$/.test(p.video.file)) fail('arquivo de vídeo');
    await access(resolve(root, 'public/videos', p.video.file));
    video = { file: p.video.file, label: text(p.video.label, 160, 'descrição do vídeo'), showFirst: p.video.showFirst === true };
  }
  products.push({ collection, id, name: text(p.name, 120, 'nome'), category: text(p.category, 60, 'categoria'), description: text(p.description, 2000, 'descrição'), image: await image(p.image), gallery, video, illustrative: p.illustrative === true, priceCents: price(p.priceCents), availability: p.availability, active: true, featured: p.featured === true, variants });
}
const configured = source.settings || {};
const whatsappNumber = process.env.PUBLIC_WHATSAPP_NUMBER ?? configured.whatsappNumber ?? '';
const instagramUrl = process.env.PUBLIC_INSTAGRAM_URL ?? configured.instagramUrl ?? '';
const siteUrl = (process.env.PUBLIC_SITE_URL || configured.siteUrl || process.env.CF_PAGES_URL || '').replace(/\/$/, '');
if (whatsappNumber && !/^[1-9]\d{9,14}$/.test(whatsappNumber)) fail('WhatsApp deve conter código do país e apenas dígitos');
if (instagramUrl && !/^https:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9_.]+\/?$/.test(instagramUrl)) fail('URL do Instagram');
if (siteUrl) { const url = new URL(siteUrl); if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') fail('URL pública deve ser uma origem HTTPS'); }
const showPrices = configured.showPrices !== false;
const homeCatalog = configured.homeCatalog || 'natal';
if (!['natal', 'tradicional'].includes(homeCatalog)) fail('catálogo inicial');
const settings = { whatsappNumber, instagramUrl, siteUrl, showPrices, homeCatalog };
const template = await readFile(resolve(root, 'src/index.html'), 'utf8');
function page(product, collection = homeCatalog) {
  if (product) collection = product.collection;
  const isChristmas = collection === 'natal';
  const path = product ? `/produtos/${product.id}/` : catalogPath(collection, homeCatalog);
  const visible = products.filter(p => p.collection === collection);
  const title = product ? `${product.name} | ${isChristmas ? 'Natal — ' : ''}Maximos Confeitaria` : isChristmas ? 'Catálogo de Natal | Maximos Confeitaria' : 'Maximos Confeitaria | Catálogo de doces artesanais';
  const description = isChristmas ? 'Sobremesas para compartilhar no Natal. Conheça a seleção da Maximos Confeitaria e consulte tamanhos, valores e disponibilidade pelo WhatsApp.' : 'Brownies, doces no pote e tortas artesanais. Escolha seus favoritos e faça sua encomenda pelo WhatsApp.';
  const fallbackImage = isChristmas ? 'logo.webp' : 'compartilhar-catalogo-v2.jpg';
  const image = product?.image || fallbackImage;
  const squareLogo = image === 'logo.webp';
  const jpeg = image.endsWith('.jpg');
  const categories = [...new Set(visible.map(p => p.category))];
  const filters = ['Todos', ...categories].map((c, i) => `<button class="${i === 0 ? 'active' : ''}" data-filter="${escape(c)}" aria-pressed="${i === 0}">${c === 'Todos' ? 'Todos os doces' : escape(c)}</button>`).join('');
  const switcher = `<nav class="collection-switch" aria-label="Escolher catálogo"><a href="${catalogPath('natal', homeCatalog)}"${isChristmas ? ' aria-current="page"' : ''}>Catálogo de Natal</a><a href="${catalogPath('tradicional', homeCatalog)}"${!isChristmas ? ' aria-current="page"' : ''}>Catálogo tradicional</a>${isChristmas ? '<button class="snow-toggle" type="button" aria-pressed="false" hidden>Pausar neve</button>' : ''}</nav>`;
  const replacements = {
    __TITLE__: escape(title), __DESCRIPTION__: escape(product?.illustrative ? product.description + ' Imagem meramente ilustrativa.' : product?.description || description),
    __OG_IMAGE__: escape(`${siteUrl}/images/${image}`), __OG_IMAGE_TYPE__: jpeg ? 'image/jpeg' : 'image/webp',
    __OG_WIDTH__: jpeg ? '1200' : '960', __OG_HEIGHT__: jpeg ? '630' : squareLogo ? '960' : '1440',
    __OG_ALT__: escape(product?.illustrative ? product.name + ' (imagem meramente ilustrativa)' : product?.name || (isChristmas ? 'Maximos Confeitaria — Catálogo de Natal' : 'Maximos Confeitaria — catálogo de doces artesanais')),
    __CANONICAL__: siteUrl ? `<link rel="canonical" href="${escape(siteUrl + path)}"><meta property="og:url" content="${escape(siteUrl + path)}">` : '',
    __BODY_CLASS__: isChristmas ? 'christmas-page' : 'traditional-page',
    __SEASON_EFFECT__: isChristmas ? '<div class="snowfall" aria-hidden="true"><div class="snow-layer snow-far"></div><div class="snow-layer snow-middle"></div><div class="snow-layer snow-near"></div></div>' : '',
    __TOP_NOTE__: isChristmas ? 'Natal Maximos · Sobremesas para compartilhar' : 'Confeitaria artesanal · Feito com cuidado, para você.',
    __COLLECTION_SWITCH__: switcher,
    __NAV__: `<a href="${catalogPath('natal', homeCatalog)}">Natal</a><a href="${catalogPath('tradicional', homeCatalog)}">Catálogo tradicional</a><a href="#depoimentos">Depoimentos</a><a href="#como-pedir">Como pedir</a>`,
    __EYEBROW__: isChristmas ? 'PARA A SUA CELEBRAÇÃO' : 'ESCOLHA A SUA DOÇURA',
    __HEADING__: isChristmas ? 'Catálogo de Natal' : 'Nosso catálogo',
    __INTRO__: isChristmas ? 'Sobremesas para compartilhar e lembrancinhas para presentear.<br>Escolha seus favoritos e consulte os detalhes pelo WhatsApp.' : 'De colher, em camadas, para saborear.<br>Encontre o doce que combina com você.',
    __CATALOG_NOTICE__: isChristmas ? '<div class="christmas-notice"><strong>Encomendas de Natal</strong><p>Todas as tortas rendem de <b>12 a 15 pedaços</b>.</p><p>Valores, prazos e entrega ou retirada serão confirmados no atendimento.</p></div>' : '',
    __FILTERS__: filters, __PRODUCTS__: catalogProducts(visible, showPrices, collection),
    __DATA__: JSON.stringify({ settings, products, collection }).replace(/</g, '\\u003c')
  };
  return template.replace(/__[A-Z_]+__/g, key => replacements[key] ?? key);
}
// Apenas a saída gerada deste módulo é substituída.
await rm(dist, { recursive: true, force: true }); await mkdir(dist, { recursive: true });
await cp(resolve(root, 'public'), dist, { recursive: true });
for (const name of ['app.mjs', 'core.mjs', 'styles.css']) await cp(resolve(root, 'src', name), resolve(dist, name));
for (const collection of ['natal', 'tradicional']) {
  // Os endereços de cada seleção continuam válidos ao trocar a página inicial.
  const paths = new Set([catalogPath(collection, homeCatalog), collection === 'natal' ? '/natal/' : '/catalogo/']);
  for (const path of paths) {
    const folder = resolve(dist, '.' + path);
    await mkdir(folder, { recursive: true });
    await writeFile(resolve(folder, 'index.html'), page(null, collection));
  }
}
const feedbackEndpoint = process.env.PUBLIC_FEEDBACK_URL || configured.feedbackEndpoint || '';
let feedbackOrigin = '';
if (feedbackEndpoint) {
  const endpoint = new URL(feedbackEndpoint);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || !endpoint.hostname.endsWith('.supabase.co') || endpoint.pathname !== '/functions/v1/feedback') fail('endpoint de feedback');
  feedbackOrigin = endpoint.origin;
}
const feedbackTemplate = await readFile(resolve(root, 'src/feedback.html'), 'utf8');
const feedbackPage = feedbackTemplate
  .replace('__STARS__', [1,2,3,4,5].map(n => `<label><input type="radio" name="rating" value="${n}" required aria-label="${n} ${n===1?'estrela':'estrelas'}"><span aria-hidden="true">★<small>${n}</small></span></label>`).join(''))
  .replace('__PRODUCT_OPTIONS__', products.map(p=>`<option value="${escape(p.name)}">${escape(p.name)}</option>`).join(''))
  .replace('__FEEDBACK_CONFIG__', JSON.stringify({endpoint:feedbackEndpoint,whatsappNumber}).replace(/</g,'\\u003c'));
await mkdir(resolve(dist,'avaliar'),{recursive:true});
await writeFile(resolve(dist,'avaliar/index.html'),feedbackPage);
for (const name of ['feedback.css','feedback.mjs']) await cp(resolve(root,'src',name),resolve(dist,name));
const headers = await readFile(resolve(dist,'_headers'),'utf8');
await writeFile(resolve(dist,'_headers'),headers.replace("connect-src 'self'",`connect-src 'self'${feedbackOrigin?' '+feedbackOrigin:''}`));
for (const product of products) {
  const folder = resolve(dist, 'produtos', product.id); await mkdir(folder, { recursive: true });
  await writeFile(resolve(folder, 'index.html'), page(product));
}
await writeFile(resolve(dist, '404.html'), '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Página não encontrada | Maximos</title><body style="font-family:Georgia;background:#faf8f4;color:#39261f;padding:10%"><h1>Este doce mudou de lugar.</h1><p>A página que você procurou não está disponível.</p><a href="/">Voltar ao catálogo da Maximos Confeitaria</a></body></html>');
await writeFile(resolve(dist, 'robots.txt'), `User-agent: *\nAllow: /\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ''}`);
if (siteUrl) await writeFile(resolve(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[catalogPath('natal', homeCatalog), catalogPath('tradicional', homeCatalog), ...products.map(p => `/produtos/${p.id}/`)].map(path => `<url><loc>${escape(siteUrl + path)}</loc></url>`).join('')}</urlset>`);
console.log(`Build concluído: ${products.length} produtos → ${dist}`);
if (!whatsappNumber) console.log('WhatsApp pendente: envio de pedidos desativado.');
if (!siteUrl) console.log('URL pública pendente: canonical e sitemap serão gerados quando PUBLIC_SITE_URL ou CF_PAGES_URL estiver configurado.');

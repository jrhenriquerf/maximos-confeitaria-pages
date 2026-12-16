const codigos = {"confeitaria":["11111110001001111001001111111","10000010010000111111101000001","10111010100100110010101011101","10111010010010100010001011101","10111010010010010011001011101","10000010001111011101101000001","11111110101010101010101111111","00000000100101001111100000000","11101111100011001100111000100","11110100010111001110111001001","10011011001110100110110110111","00000000111011101100100110010","01001011101111011100111001011","00001100111101001000111001001","10110011100001001010110011011","11001001110011111110101111010","01000010111111011101111101011","01100100001001001100101001101","10101010110010000010001110011","01111000011011110110101101010","10100011001001001111111110000","00000000110011101001100010111","11111110110001101001101011011","10000010101111111110100011001","10111010101011100100111110010","10111010011010001100110110111","10111010110011000110100111001","10000010111111010111101000010","11111110100011001101111100011"],"signature":["11111110010011110001001111111","10000010001111111001101000001","10111010111010101010001011101","10111010011100110011101011101","10111010001001110011001011101","10000010010000110111001000001","11111110101010101010101111111","00000000111011111111100000000","11101111101101000110011000100","00010000001101001000111001001","11011011010001000100010110111","11100001100101110101000110010","01110011000011001100111001011","00100000110110001100111001001","01101011111111000110110011011","00010101110011100110101111010","10010011100100101101111101011","00001101110100001000101001101","10101110101001000100001110011","01010000101100001110101101010","10111111111010011100111110000","00000000111111000001100010111","11111110111110101001101011011","10000010100011100110100011010","10111010111100100110111110000","10111010011100101000000110111","10111010110001001100010111001","10000010101100000101110000010","11111110111010001101110100011"],"instagram-confeitaria":["111111100000101000101110001111111","100000101111111001001100001000001","101110101110110011101110101011101","101110101111000100010111001011101","101110100011100101100001001011101","100000100111011011001110001000001","111111101010101010101010101111111","000000001000000000100001000000000","100000101010111101000011111001110","011010000110001100110101000011100","101100110011100110101010111010110","100110001000001110000011010111100","110001101010011011111110101100001","110110000111001010001001001100111","011110101010011001110000011111110","110100010010001100010000010101101","010011111001011001010011110111001","010000010001000111111111111001111","101111100011000100011001011101101","111110011000101101110101010011110","101001100100000110001110110111001","101101011001111011101011010010100","101000110100101111001110010000010","101100000010100000000000111001101","110001110101101110010000111111000","000000001110101110111001100010101","111111100000011110101101101010110","100000100001010100010001100011111","101110100110111000100100111111010","101110100111001011001011010110001","101110100010011011001110100110111","100000100000001110011010001111100","111111101101001001110011100100010"]};
document.querySelectorAll('canvas[data-marca]').forEach((canvas) => {
  const linhas = codigos[canvas.dataset.marca];
  const ctx = canvas.getContext('2d');
  const margem = 4;
  const modulo = 10;
  canvas.width = canvas.height = (linhas.length + 2 * margem) * modulo;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  linhas.forEach((linha, y) => {
    [...linha].forEach((bit, x) => {
      if (bit === '1') ctx.fillRect((x + margem) * modulo, (y + margem) * modulo, modulo, modulo);
    });
  });
});
const todosQuadros = [...document.querySelectorAll('.quadro')];
const barra = document.querySelector('.progresso');
const pausa = document.querySelector('#pausa');
const telaCheia = document.querySelector('#tela-cheia');
const seletorMarca = document.querySelector('#marca');
let quadros = todosQuadros;
let indice = 0;
let progresso = 0;
let tocando = true;
let anterior = performance.now();
let sumirControles;

function mostrar(novoIndice) {
  quadros[indice].hidden = true;
  indice = (novoIndice + quadros.length) % quadros.length;
  quadros[indice].hidden = false;
  progresso = 0;
  barra.style.transform = 'scaleX(0)';
  anterior = performance.now();
}

function atualizar(agora) {
  if (tocando && !document.hidden) {
    progresso += Math.min(Math.max(agora - anterior, 0), 100);
    const duracao = Number(quadros[indice].dataset.segundos) * 1000;
    barra.style.transform = 'scaleX(' + Math.min(progresso / duracao, 1) + ')';
    if (progresso >= duracao) mostrar(indice + 1);
  }
  anterior = agora;
  requestAnimationFrame(atualizar);
}

function alternarPausa() {
  tocando = !tocando;
  pausa.textContent = tocando ? 'Pausar' : 'Retomar';
}

function filtrarMarca() {
  const atual = quadros[indice];
  const marca = seletorMarca?.value ?? 'ambas';
  quadros = marca === 'ambas' ? todosQuadros : todosQuadros.filter((quadro) => quadro.classList.contains(marca));
  const novoIndice = quadros.indexOf(atual);
  if (novoIndice !== -1) {
    indice = novoIndice;
    return;
  }
  atual.hidden = true;
  mostrar(0);
}

async function alternarTela() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    telaCheia.textContent = 'Use F11';
  }
}

function exibirControles() {
  document.body.classList.add('ativo');
  clearTimeout(sumirControles);
  sumirControles = setTimeout(() => document.body.classList.remove('ativo'), 2600);
}

document.querySelector('#voltar').addEventListener('click', () => mostrar(indice - 1));
document.querySelector('#avancar').addEventListener('click', () => mostrar(indice + 1));
pausa.addEventListener('click', alternarPausa);
telaCheia.addEventListener('click', alternarTela);
seletorMarca?.addEventListener('change', filtrarMarca);
document.addEventListener('fullscreenchange', () => {
  telaCheia.textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia';
  if (document.activeElement === telaCheia) telaCheia.blur();
});
document.addEventListener('pointermove', exibirControles);
document.addEventListener('pointerdown', exibirControles);
document.addEventListener('keydown', (evento) => {
  if (evento.altKey || evento.ctrlKey || evento.metaKey || evento.repeat || evento.target.closest('select')) return;
  if (evento.key === 'ArrowRight') mostrar(indice + 1);
  else if (evento.key === 'ArrowLeft') mostrar(indice - 1);
  else if (evento.key.toLowerCase() === 'f') alternarTela();
  else if (evento.code === 'Space' && !evento.target.closest('a, button')) alternarPausa();
  else return;
  evento.preventDefault();
});

mostrar(0);
filtrarMarca();
exibirControles();
requestAnimationFrame(atualizar);

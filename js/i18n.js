/* Textos em português e inglês, com troca ao vivo. */
const DICT = {
  pt: {
    kicker: 'Rio de Janeiro → Nova York → Rio',
    tagline: 'Correio expresso entre o sol de Ipanema e a noite de Manhattan.',
    lineBadge: 'Linha expressa 09',
    routeMissions: 'Missões na rota',
    heroTag: '3 faixas · velocidade total',
    citySubRio: '18:12 · COPACABANA',
    citySubNy: '23:40 · MANHATTAN',
    play: 'Correr',
    retry: 'Correr de novo',
    shop: 'Mensageiros',
    shopTitle: 'Mensageiros',
    best: 'Recorde',
    coins: 'Moedas',
    score: 'Pontos',
    distance: 'Distância',
    runCoins: 'Moedas',
    wallet: 'Guardadas',
    newBest: 'Novo recorde!',
    needMoreCoins: 'Faltam {n} moedas',
    previewTag: 'Prévia',
    shopHint: 'Toque num mensageiro para ver em 3D',
    bootError: 'Não foi possível carregar o motor 3D. Verifique a conexão e recarregue.',
    canvasLabel: 'Corrida 3D em três faixas entre o Rio de Janeiro e Nova York',
    paused: 'Pausa',
    resume: 'Continuar',
    restart: 'Reiniciar',
    menu: 'Menu',
    overKicker: 'Entrega interrompida',
    pause: 'Pausar',
    close: 'Fechar',
    sound: 'Som',
    lang: 'Idioma',
    combo: 'combo',
    swipeSide: '↔',
    hintSide: 'faixa',
    hintUp: 'pular',
    hintDown: 'deslizar',
    buy: 'Comprar',
    select: 'Escolher',
    selected: 'Em uso',
    notEnough: 'Faltam moedas',
    missionDone: 'Missão cumprida: {name}',
    shieldSave: 'O escudo segurou o impacto',
    nearMiss: 'Por pouco!',
    nearMissBonus: 'Por pouco +{n}',
    slideBonus: 'Raspando! +{n}',
    comboUp: 'Combo ×{n}!',
    powerMagnet: 'Ímã',
    powerShield: 'Escudo',
    powerDouble: 'Pontos ×2',
    powerJetpack: 'Jato',
    powerGot: '{name} ativado',
    cityRio: 'Rio de Janeiro',
    cityNy: 'Nova York',
    toRio: '→ Rio',
    toNy: '→ Nova York',
    missionCoins: 'Apanhe {n} moedas',
    missionDistance: 'Corra {n} metros',
    missionPower: 'Use {n} turbos',
    missionCombo: 'Chegue ao combo ×{n}',
    missionTrain: 'Suba em {n} trens',
    missionSlide: 'Passe por baixo de {n} vigas',
    char_kiko: 'Equilibrado em qualquer faixa',
    char_nina: 'Ímã dura 50% mais',
    char_tupa: 'Escudo dura 50% mais',
    char_zulmira: 'Moedas valem +20%'
  },
  en: {
    kicker: 'Rio de Janeiro → New York → Rio',
    tagline: 'Express courier from Ipanema sunset to the neon of Manhattan.',
    lineBadge: 'Express line 09',
    routeMissions: 'Route missions',
    heroTag: '3 lanes · full speed',
    citySubRio: '18:12 · COPACABANA',
    citySubNy: '23:40 · MANHATTAN',
    play: 'Run',
    retry: 'Run again',
    shop: 'Couriers',
    shopTitle: 'Couriers',
    best: 'Best',
    coins: 'Coins',
    score: 'Score',
    distance: 'Distance',
    runCoins: 'Coins',
    wallet: 'Banked',
    newBest: 'New best!',
    needMoreCoins: '{n} more coins needed',
    previewTag: 'Preview',
    shopHint: 'Tap a courier to preview in 3D',
    bootError: 'Could not load the 3D engine. Check your connection and reload.',
    canvasLabel: '3D lane runner between Rio de Janeiro and New York',
    paused: 'Paused',
    resume: 'Resume',
    restart: 'Restart',
    menu: 'Menu',
    overKicker: 'Delivery interrupted',
    pause: 'Pause',
    close: 'Close',
    sound: 'Sound',
    lang: 'Language',
    combo: 'combo',
    swipeSide: '↔',
    hintSide: 'lane',
    hintUp: 'jump',
    hintDown: 'slide',
    buy: 'Buy',
    select: 'Select',
    selected: 'Active',
    notEnough: 'Not enough coins',
    missionDone: 'Mission complete: {name}',
    shieldSave: 'The shield took the hit',
    nearMiss: 'Close call!',
    nearMissBonus: 'Close call +{n}',
    slideBonus: 'Squeaky clean! +{n}',
    comboUp: 'Combo ×{n}!',
    powerMagnet: 'Magnet',
    powerShield: 'Shield',
    powerDouble: 'Score ×2',
    powerJetpack: 'Jetpack',
    powerGot: '{name} on',
    cityRio: 'Rio de Janeiro',
    cityNy: 'New York',
    toRio: '→ Rio',
    toNy: '→ New York',
    missionCoins: 'Collect {n} coins',
    missionDistance: 'Run {n} metres',
    missionPower: 'Use {n} power-ups',
    missionCombo: 'Reach combo ×{n}',
    missionTrain: 'Land on {n} trains',
    missionSlide: 'Slide under {n} beams',
    char_kiko: 'Balanced on every lane',
    char_nina: 'Magnet lasts 50% longer',
    char_tupa: 'Shield lasts 50% longer',
    char_zulmira: 'Coins worth +20%'
  }
};

let current = 'pt';

export function lang() { return current; }

export function t(key, vars) {
  let s = (DICT[current] && DICT[current][key]) || (DICT.en[key] || key);
  if (vars) {
    for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  }
  return s;
}

export function setLang(code) {
  current = code === 'en' ? 'en' : 'pt';
  document.documentElement.lang = current === 'en' ? 'en' : 'pt-BR';
  applyStatic();
  return current;
}

export function applyStatic() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.title = current === 'pt' ? 'Rota Nove — Rio · Nova York' : 'Rota Nove — Rio · New York';
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
}

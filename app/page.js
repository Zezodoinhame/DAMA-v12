'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';

const PieChart = dynamic(() => import('recharts').then(m => m.PieChart), { ssr: false });
const Pie = dynamic(() => import('recharts').then(m => m.Pie), { ssr: false });
const Cell = dynamic(() => import('recharts').then(m => m.Cell), { ssr: false });
const AreaChart = dynamic(() => import('recharts').then(m => m.AreaChart), { ssr: false });
const Area = dynamic(() => import('recharts').then(m => m.Area), { ssr: false });
const XAxis = dynamic(() => import('recharts').then(m => m.XAxis), { ssr: false });
const YAxis = dynamic(() => import('recharts').then(m => m.YAxis), { ssr: false });
const Tooltip = dynamic(() => import('recharts').then(m => m.Tooltip), { ssr: false });
const ResponsiveContainer = dynamic(() => import('recharts').then(m => m.ResponsiveContainer), { ssr: false });

const fmt = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtK = (v) => v >= 1e6 ? 'R$ ' + (v/1e6).toFixed(2) + 'M' : v >= 1e3 ? 'R$ ' + (v/1e3).toFixed(1) + 'K' : fmt(v);
const pct = (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
const parseNum = (s) => parseFloat(String(s||'').replace(/[^\d,.-]/g,'').replace(',','.')) || 0;

// Indexadores disponíveis
const INDEXADORES = ['%CDI', 'CDI+', 'IPCA+', 'PRE', 'IGPM+'];

const ACOES = {
  PETR4: { nome: 'Petrobras PN', setor: 'Petróleo', preco: 36.80, vr: 1.25, dy: 14.2 },
  VALE3: { nome: 'Vale ON', setor: 'Mineração', preco: 59.20, vr: -0.85, dy: 8.5 },
  ITUB4: { nome: 'Itaú Unibanco PN', setor: 'Bancos', preco: 33.50, vr: 0.45, dy: 6.8 },
  BBDC4: { nome: 'Bradesco PN', setor: 'Bancos', preco: 11.90, vr: -0.35, dy: 9.2 },
  BBAS3: { nome: 'Banco do Brasil', setor: 'Bancos', preco: 27.80, vr: 0.92, dy: 11.5 },
  WEGE3: { nome: 'WEG ON', setor: 'Industriais', preco: 53.80, vr: 1.55, dy: 1.2 },
  RENT3: { nome: 'Localiza ON', setor: 'Locação', preco: 38.50, vr: 0.72, dy: 2.8 },
  EMBR3: { nome: 'Embraer ON', setor: 'Aviação', preco: 56.40, vr: 2.35, dy: 0.8 },
  ELET3: { nome: 'Eletrobras ON', setor: 'Energia', preco: 36.50, vr: 0.82, dy: 4.5 },
  SBSP3: { nome: 'Sabesp ON', setor: 'Saneamento', preco: 95.80, vr: 1.25, dy: 2.5 },
};

const FIIS = {
  HGLG11: { nome: 'CSHG Logística', seg: 'Logística', preco: 156.80, dy: 8.8 },
  XPLG11: { nome: 'XP Log', seg: 'Logística', preco: 96.50, dy: 9.5 },
  HGBS11: { nome: 'Hedge Brasil Shopping', seg: 'Shoppings', preco: 195.50, dy: 8.2 },
  XPML11: { nome: 'XP Malls', seg: 'Shoppings', preco: 100.80, dy: 9.0 },
  MXRF11: { nome: 'Maxi Renda', seg: 'Papel', preco: 9.85, dy: 12.5 },
  KNCR11: { nome: 'Kinea Rendimentos', seg: 'Papel', preco: 100.20, dy: 11.2 },
  KNRI11: { nome: 'Kinea Renda Imob', seg: 'Lajes', preco: 140.50, dy: 8.0 },
  BCFF11: { nome: 'BTG Pactual FoF', seg: 'FoF', preco: 67.50, dy: 10.8 },
};

const FUNDOS = {
  '97929213000134': { nome: 'Alaska Black FIC FIA II', classe: 'Ações', gestor: 'Alaska', rentMes: 2.15, rentAno: 18.5, rent12m: 22.8 },
  '11314664000130': { nome: 'SPX Nimitz FIC FIM', classe: 'Multimercado', gestor: 'SPX', rentMes: 1.25, rentAno: 14.8, rent12m: 16.2 },
  '73232530000139': { nome: 'Verde FIC FIM', classe: 'Multimercado', gestor: 'Verde', rentMes: 1.18, rentAno: 14.5, rent12m: 16.8 },
  '06916384000173': { nome: 'Dynamo Cougar FIC FIA', classe: 'Ações', gestor: 'Dynamo', rentMes: 1.65, rentAno: 16.5, rent12m: 20.2 },
};

const HISTORICO = (() => {
  const m = []; const h = new Date(); let c = 100, i = 100, d = 100;
  for (let x = 24; x >= 0; x--) {
    const dt = new Date(h); dt.setMonth(dt.getMonth() - x);
    c *= (1 + (0.8 + Math.random() * 2.5) / 100);
    i *= (1 + (-0.5 + Math.random() * 1.5) / 100);
    d *= (1 + (0.9 + Math.random() * 0.3) / 100);
    m.push({ mes: dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }), carteira: +((c - 100)).toFixed(1), ibov: +((i - 100)).toFixed(1), cdi: +((d - 100)).toFixed(1) });
  }
  return m;
})();

// API B3 Pública - Maiores Altas e Baixas do IBOV em tempo real
async function fetchB3IBOV() {
  try {
    const res = await fetch('https://cotacao.b3.com.br/mds/api/v1/InstrumentPriceFluctuation/ibov');
    const data = await res.json();
    return {
      timestamp: data.Msg?.dtTm || new Date().toISOString(),
      altas: (data.SctyHghstIncrLst || []).map(item => ({
        ticker: item.symb,
        nome: item.desc?.trim(),
        preco: item.SctyQtn?.curPrc,
        variacao: item.SctyQtn?.prcFlcn
      })),
      baixas: (data.SctyHghstDrpLst || []).map(item => ({
        ticker: item.symb,
        nome: item.desc?.trim(),
        preco: item.SctyQtn?.curPrc,
        variacao: item.SctyQtn?.prcFlcn
      }))
    };
  } catch (e) {
    console.error('Erro API B3:', e);
    return { altas: [], baixas: [], timestamp: null };
  }
}

// BRAPI - Cotações em tempo real com chave API
const BRAPI_TOKEN = 'vYDMkbyFv3zWj47mCK8TvH';

async function fetchBRAPI(tickers) {
  if (!tickers || tickers.length === 0) return {};
  try {
    const tickerStr = tickers.join(',');
    const res = await fetch('https://brapi.dev/api/quote/' + tickerStr + '?token=' + BRAPI_TOKEN);
    const data = await res.json();
    if (data.results) {
      const result = {};
      data.results.forEach(item => {
        result[item.symbol] = {
          nome: item.shortName || item.longName,
          setor: item.sector || 'N/A',
          preco: item.regularMarketPrice,
          variacao: item.regularMarketChangePercent,
          volume: item.regularMarketVolume,
          high: item.regularMarketDayHigh,
          low: item.regularMarketDayLow,
          open: item.regularMarketOpen,
          previousClose: item.regularMarketPreviousClose,
          marketCap: item.marketCap,
          dy: item.dividendYield,
          pl: item.priceEarnings,
          pvp: item.priceToBook
        };
      });
      return result;
    }
    return {};
  } catch (e) {
    console.error('Erro BRAPI:', e);
    return {};
  }
}

// Buscar cotação individual
async function fetchCotacao(ticker) {
  try {
    const res = await fetch('https://brapi.dev/api/quote/' + ticker + '?token=' + BRAPI_TOKEN + '&fundamental=true');
    const data = await res.json();
    if (data.results?.[0]) {
      const item = data.results[0];
      return {
        ticker: item.symbol,
        nome: item.shortName || item.longName,
        setor: item.sector || 'N/A',
        preco: item.regularMarketPrice,
        variacao: item.regularMarketChangePercent,
        volume: item.regularMarketVolume,
        high: item.regularMarketDayHigh,
        low: item.regularMarketDayLow,
        marketCap: item.marketCap,
        dy: item.dividendYield || 0,
        pl: item.priceEarnings || 0,
        pvp: item.priceToBook || 0,
        logo: item.logourl
      };
    }
    return null;
  } catch (e) {
    console.error('Erro BRAPI cotação:', e);
    return null;
  }
}

// Lista de FIIs para busca
async function fetchFII(ticker) {
  try {
    const res = await fetch('https://brapi.dev/api/quote/' + ticker + '?token=' + BRAPI_TOKEN);
    const data = await res.json();
    if (data.results?.[0]) {
      const item = data.results[0];
      return {
        ticker: item.symbol,
        nome: item.shortName || item.longName,
        seg: 'FII',
        preco: item.regularMarketPrice,
        variacao: item.regularMarketChangePercent,
        dy: item.dividendYield || 0,
        pvp: item.priceToBook || 0
      };
    }
    return null;
  } catch (e) {
    console.error('Erro BRAPI FII:', e);
    return null;
  }
}

// Fetch Boletim Focus com projeções para múltiplos anos
async function fetchBCBCompleto() {
  const resultado = {
    selic: { atual: null, projecoes: {} },
    ipca: { projecoes: {} },
    pib: { projecoes: {} },
    cambio: { projecoes: {} },
    igpm: { projecoes: {} },
    cdi: { atual: null }
  };
  
  const anoAtual = new Date().getFullYear();
  const anos = [anoAtual, anoAtual + 1, anoAtual + 2, anoAtual + 3];
  
  // Buscar SELIC atual (meta)
  try {
    const res = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json');
    const d = await res.json();
    if (d?.[0]) resultado.selic.atual = parseFloat(d[0].valor);
  } catch {}
  
  // Buscar CDI atual
  try {
    const res = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.4189/dados/ultimos/1?formato=json');
    const d = await res.json();
    if (d?.[0]) resultado.cdi.atual = parseFloat(d[0].valor);
  } catch {}
  
  // Buscar projeções Focus para cada ano
  for (const ano of anos) {
    for (const [indicador, chave] of [['Selic', 'selic'], ['IPCA', 'ipca'], ['PIB Total', 'pib'], ['Câmbio', 'cambio'], ['IGP-M', 'igpm']]) {
      try {
        const url = 'https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador%20eq%20%27' + encodeURIComponent(indicador) + '%27%20and%20DataReferencia%20eq%20%27' + ano + '%27&$orderby=Data%20desc&$top=1&$format=json';
        const res = await fetch(url);
        const d = await res.json();
        if (d.value?.[0]) {
          resultado[chave].projecoes[ano] = d.value[0].Mediana;
        }
      } catch {}
    }
  }
  
  return resultado;
}

export default function Home() {
  const [portfolio, setPortfolio] = useState([{ id: 1, produto: '', indexador: '%CDI', taxa: '', tributacao: 'ISENTO', prazo: '', valor: '' }]);
  const [client, setClient] = useState({ nome: '', idade: '', perfilRisco: 'Moderado', horizonte: 'Longo Prazo' });
  const [acoes, setAcoes] = useState([]);
  const [fiis, setFiis] = useState([]);
  const [fundos, setFundos] = useState([]);
  const [ticker, setTicker] = useState('');
  const [qtdAcao, setQtdAcao] = useState('100');
  const [fiiTicker, setFiiTicker] = useState('');
  const [qtdFii, setQtdFii] = useState('100');
  const [b3Data, setB3Data] = useState({ altas: [], baixas: [], timestamp: null });
  const [cnpj, setCnpj] = useState('');
  const [valorFundo, setValorFundo] = useState('');
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [generating, setGenerating] = useState(false);
  const [bcbData, setBcbData] = useState(null);
  const [view, setView] = useState('dashboard');

  useEffect(() => { fetchBCBCompleto().then(setBcbData); }, []);
  
  // Buscar dados B3 em tempo real
  useEffect(() => {
    fetchB3IBOV().then(setB3Data);
    const interval = setInterval(() => fetchB3IBOV().then(setB3Data), 60000); // Atualiza a cada 60s
    return () => clearInterval(interval);
  }, []);
  
  const showMsg = useCallback((t, tp) => { setMsg({ text: t, type: tp || 'error' }); setTimeout(() => setMsg({ text: '', type: '' }), 4000); }, []);

  const addRowRF = useCallback(() => setPortfolio(p => [...p, { id: Date.now(), produto: '', indexador: '%CDI', taxa: '', tributacao: 'ISENTO', prazo: '', valor: '' }]), []);
  const removeRowRF = useCallback((id) => setPortfolio(p => p.length > 1 ? p.filter(x => x.id !== id) : p), []);
  const updateRowRF = useCallback((id, k, v) => setPortfolio(p => p.map(x => x.id === id ? { ...x, [k]: v } : x)), []);

  const addAcao = useCallback(async () => {
    const t = ticker.toUpperCase().trim(); if (!t) return;
    if (acoes.find(a => a.ticker === t)) { showMsg(t + ' já adicionado'); return; }
    
    // Primeiro tenta BRAPI em tempo real
    showMsg('Buscando ' + t + '...', 'info');
    const cotacao = await fetchCotacao(t);
    
    if (cotacao) {
      const q = parseInt(qtdAcao) || 100;
      setAcoes(p => [...p, { 
        ticker: t, 
        nome: cotacao.nome,
        setor: cotacao.setor,
        preco: cotacao.preco,
        vr: cotacao.variacao,
        dy: cotacao.dy,
        pl: cotacao.pl,
        pvp: cotacao.pvp,
        quantidade: q, 
        valorTotal: cotacao.preco * q,
        logo: cotacao.logo
      }]);
      setTicker(''); 
      setQtdAcao('100'); 
      showMsg(t + ' adicionado! Preço: ' + fmt(cotacao.preco), 'success');
    } else {
      // Fallback para base local
      const d = ACOES[t];
      if (d) { 
        const q = parseInt(qtdAcao) || 100; 
        setAcoes(p => [...p, { ticker: t, ...d, quantidade: q, valorTotal: d.preco * q }]); 
        setTicker(''); 
        setQtdAcao('100'); 
        showMsg(t + ' adicionado (dados locais)', 'success'); 
      } else {
        showMsg('Ticker não encontrado na BRAPI');
      }
    }
  }, [ticker, qtdAcao, acoes, showMsg]);

  const addFII = useCallback(async () => {
    const t = fiiTicker.toUpperCase().trim(); if (!t) return;
    if (fiis.find(f => f.ticker === t)) { showMsg(t + ' já adicionado'); return; }
    
    // Primeiro tenta BRAPI em tempo real
    showMsg('Buscando ' + t + '...', 'info');
    const cotacao = await fetchFII(t);
    
    if (cotacao) {
      const q = parseInt(qtdFii) || 100;
      setFiis(p => [...p, { 
        ticker: t, 
        nome: cotacao.nome,
        seg: cotacao.seg,
        preco: cotacao.preco,
        vr: cotacao.variacao,
        dy: cotacao.dy,
        pvp: cotacao.pvp,
        quantidade: q, 
        valorTotal: cotacao.preco * q
      }]);
      setFiiTicker(''); 
      setQtdFii('100'); 
      showMsg(t + ' adicionado! Preço: ' + fmt(cotacao.preco), 'success');
    } else {
      // Fallback para base local
      const d = FIIS[t];
      if (d) { 
        const q = parseInt(qtdFii) || 100; 
        setFiis(p => [...p, { ticker: t, ...d, quantidade: q, valorTotal: d.preco * q }]); 
        setFiiTicker(''); 
        setQtdFii('100'); 
        showMsg(t + ' adicionado (dados locais)', 'success'); 
      } else {
        showMsg('FII não encontrado na BRAPI');
      }
    }
  }, [fiiTicker, qtdFii, fiis, showMsg]);

  const addFundo = useCallback(() => {
    const c = cnpj.replace(/\D/g, ''); if (c.length < 14) { showMsg('CNPJ inválido'); return; }
    if (fundos.find(f => f.cnpj === c)) { showMsg('Fundo já adicionado'); return; }
    const d = FUNDOS[c];
    if (d) { setFundos(p => [...p, { cnpj: c, ...d, valorInvestido: parseNum(valorFundo) || 10000 }]); setCnpj(''); setValorFundo(''); showMsg(d.nome + ' adicionado!', 'success'); }
    else showMsg('CNPJ não encontrado');
  }, [cnpj, valorFundo, fundos, showMsg]);

  // Formatar taxa com indexador
  const formatarTaxa = (item) => {
    if (!item.taxa) return '-';
    const t = item.taxa;
    switch (item.indexador) {
      case '%CDI': return t + '% do CDI';
      case 'CDI+': return 'CDI + ' + t + '%';
      case 'IPCA+': return 'IPCA + ' + t + '%';
      case 'IGPM+': return 'IGP-M + ' + t + '%';
      case 'PRE': return t + '% a.a.';
      default: return t;
    }
  };

  const totalRF = portfolio.reduce((s, p) => s + parseNum(p.valor), 0);
  const totalAcoes = acoes.reduce((s, a) => s + a.valorTotal, 0);
  const totalFIIs = fiis.reduce((s, f) => s + f.valorTotal, 0);
  const totalFundos = fundos.reduce((s, f) => s + f.valorInvestido, 0);
  const patrimonio = totalRF + totalAcoes + totalFIIs + totalFundos;
  const ativosRF = portfolio.filter(p => p.produto && parseNum(p.valor) > 0);
  const percRF = patrimonio > 0 ? Math.round((totalRF / patrimonio) * 100) : 0;
  const percRV = patrimonio > 0 ? Math.round((totalAcoes / patrimonio) * 100) : 0;
  const percFIIs = patrimonio > 0 ? Math.round((totalFIIs / patrimonio) * 100) : 0;
  const percFundos = patrimonio > 0 ? Math.round((totalFundos / patrimonio) * 100) : 0;
  const isentos = ativosRF.filter(p => p.tributacao === 'ISENTO').reduce((s, p) => s + parseNum(p.valor), 0) + totalFIIs;
  const percIsento = patrimonio > 0 ? Math.round((isentos / patrimonio) * 100) : 0;
  const totalAtivos = ativosRF.length + acoes.length + fiis.length + fundos.length;
  const isValid = totalAtivos > 0 && patrimonio > 0;

  const pieData = [
    { name: 'Renda Fixa', value: totalRF, color: '#8b5cf6' },
    { name: 'Ações', value: totalAcoes, color: '#06b6d4' },
    { name: 'FIIs', value: totalFIIs, color: '#10b981' },
    { name: 'Fundos', value: totalFundos, color: '#f59e0b' },
  ].filter(d => d.value > 0);

  // Anos para projeções
  const anoAtual = new Date().getFullYear();
  const anosProjecao = [anoAtual, anoAtual + 1, anoAtual + 2, anoAtual + 3];

  const projecoes = useMemo(() => {
    const anos = [2025, 2026, 2027, 2028, 2029, 2030, 2031];
    const t = { o: [0.155, 0.14, 0.13, 0.12, 0.115, 0.11, 0.105], b: [0.145, 0.12, 0.105, 0.10, 0.10, 0.10, 0.10], c: [0.125, 0.105, 0.09, 0.085, 0.08, 0.08, 0.08] };
    let o = patrimonio || 100000, b = patrimonio || 100000, c = patrimonio || 100000;
    return anos.map((ano, i) => { if (i > 0) { o *= (1 + t.o[i]); b *= (1 + t.b[i]); c *= (1 + t.c[i]); } return { ano, otimista: Math.round(o), base: Math.round(b), conservador: Math.round(c) }; });
  }, [patrimonio]);

  const gerarPDF = async () => {
    setGenerating(true);
    try {
      const { jsPDF } = await import('jspdf');
      await import('jspdf-autotable');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 15;
      let y = 0;

      const DARK = [10, 10, 15], PURPLE = [139, 92, 246], CYAN = [6, 182, 212], GREEN = [16, 185, 129], WHITE = [255, 255, 255], GRAY = [148, 163, 184];
      const dataAtual = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
      const projFinal = projecoes[projecoes.length - 1];

      const drawHeader = () => {
        pdf.setFillColor(DARK[0], DARK[1], DARK[2]); pdf.rect(0, 0, W, 35, 'F');
        pdf.setFillColor(139, 92, 246); pdf.roundedRect(M, 10, 8, 8, 2, 2, 'F');
        pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(12); pdf.setFont('helvetica', 'bold'); pdf.text('DAMA', M + 12, 16);
        pdf.setFontSize(7); pdf.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]); pdf.text('INVESTIMENTOS', M + 12, 21);
        pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(14); pdf.text('Relatório de Patrimônio', W / 2, 16, { align: 'center' });
        pdf.setFontSize(8); pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.text(client.nome || 'Investidor', W / 2, 23, { align: 'center' });
        pdf.setFontSize(7); pdf.text(dataAtual, W - M, 16, { align: 'right' });
        y = 42;
      };

      const drawFooter = (pn, tp) => {
        pdf.setFillColor(DARK[0], DARK[1], DARK[2]); pdf.rect(0, H - 10, W, 10, 'F');
        pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.setFontSize(6); pdf.text('DAMA Investimentos | Fonte: BCB Boletim Focus | Documento informativo', M, H - 4);
        pdf.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]); pdf.text(pn + '/' + tp, W - M, H - 4, { align: 'right' });
      };

      const newPage = () => { pdf.addPage(); drawHeader(); };
      const checkY = (n) => { if (y + n > H - 18) { newPage(); return true; } return false; };

      drawHeader();

      // Cards principais
      const cw = (W - M * 2 - 6) / 3;
      [[fmtK(patrimonio), 'Patrimônio Total', PURPLE], [fmtK(totalRF + totalFIIs), 'Renda Fixa + FIIs', GREEN], [fmtK(totalAcoes + totalFundos), 'Ações + Fundos', CYAN]].forEach((c, i) => {
        const x = M + i * (cw + 3);
        pdf.setFillColor(20, 20, 30); pdf.roundedRect(x, y, cw, 24, 3, 3, 'F');
        pdf.setFillColor(c[2][0], c[2][1], c[2][2]); pdf.roundedRect(x, y, cw, 3, 3, 3, 'F'); pdf.rect(x, y + 2, cw, 1, 'F');
        pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.setFontSize(7); pdf.text(c[1], x + 5, y + 10);
        pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(14); pdf.setFont('helvetica', 'bold'); pdf.text(c[0], x + 5, y + 19);
      });
      y += 32;

      // Alocação
      pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(11); pdf.setFont('helvetica', 'bold'); pdf.text('Alocação por Classe', M, y); y += 8;
      [[totalRF, percRF, 'Renda Fixa', PURPLE], [totalAcoes, percRV, 'Ações', CYAN], [totalFIIs, percFIIs, 'FIIs', GREEN], [totalFundos, percFundos, 'Fundos', [245, 158, 11]]].filter(a => a[0] > 0).forEach(a => {
        pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.setFontSize(8); pdf.text(a[2], M, y + 3);
        pdf.setFillColor(30, 30, 40); pdf.roundedRect(M + 35, y, W - M * 2 - 60, 5, 1, 1, 'F');
        pdf.setFillColor(a[3][0], a[3][1], a[3][2]); pdf.roundedRect(M + 35, y, Math.max((a[1] / 100) * (W - M * 2 - 60), 2), 5, 1, 1, 'F');
        pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(8); pdf.text(a[1] + '%', W - M, y + 3.5, { align: 'right' });
        y += 8;
      });
      y += 5;

      // Tabelas
      const ts = { theme: 'plain', styles: { fontSize: 7, cellPadding: 2, textColor: [200, 200, 200], fillColor: [15, 15, 25] }, headStyles: { fillColor: [30, 30, 45], textColor: WHITE, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [20, 20, 35] }, margin: { left: M, right: M } };

      if (ativosRF.length > 0) {
        checkY(30); pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(10); pdf.setFont('helvetica', 'bold'); pdf.text('Renda Fixa', M, y); y += 6;
        pdf.autoTable({ startY: y, head: [['Produto', 'Indexador', 'Taxa', 'Tipo', 'Valor']], body: ativosRF.map(p => [p.produto, p.indexador, formatarTaxa(p), p.tributacao, fmt(parseNum(p.valor))]), ...ts, columnStyles: { 4: { halign: 'right' } } });
        y = pdf.lastAutoTable.finalY + 8;
      }

      if (acoes.length > 0) {
        checkY(30); pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(10); pdf.text('Ações', M, y); y += 6;
        pdf.autoTable({ startY: y, head: [['Ticker', 'Empresa', 'Qtd', 'Preço', 'Total']], body: acoes.map(a => [a.ticker, a.nome, a.quantidade, fmt(a.preco), fmt(a.valorTotal)]), ...ts, columnStyles: { 4: { halign: 'right' } } });
        y = pdf.lastAutoTable.finalY + 8;
      }

      if (fiis.length > 0) {
        checkY(30); pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(10); pdf.text('Fundos Imobiliários', M, y); y += 6;
        pdf.autoTable({ startY: y, head: [['Ticker', 'Fundo', 'Qtd', 'DY', 'Total']], body: fiis.map(f => [f.ticker, f.nome, f.quantidade, f.dy + '%', fmt(f.valorTotal)]), ...ts, columnStyles: { 4: { halign: 'right' } } });
        y = pdf.lastAutoTable.finalY + 8;
      }

      if (fundos.length > 0) {
        checkY(30); pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(10); pdf.text('Fundos de Investimento', M, y); y += 6;
        pdf.autoTable({ startY: y, head: [['Fundo', 'Classe', '12M', 'Valor']], body: fundos.map(f => [f.nome.substring(0, 30), f.classe, pct(f.rent12m), fmt(f.valorInvestido)]), ...ts, columnStyles: { 3: { halign: 'right' } } });
        y = pdf.lastAutoTable.finalY + 8;
      }

      // Página Macro com Focus completo
      newPage();
      pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(12); pdf.setFont('helvetica', 'bold'); pdf.text('Boletim Focus - Projeções do Mercado', M, y);
      pdf.setFontSize(7); pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.text('Fonte: Banco Central do Brasil', M, y + 5); y += 15;

      // SELIC atual
      pdf.setFillColor(25, 25, 40); pdf.roundedRect(M, y, W - M * 2, 25, 3, 3, 'F');
      pdf.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]); pdf.roundedRect(M, y, 4, 25, 2, 2, 'F');
      pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.setFontSize(8); pdf.text('SELIC META ATUAL', M + 10, y + 8);
      pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(20); pdf.setFont('helvetica', 'bold'); 
      const selicAtual = bcbData?.selic?.atual || 15;
      pdf.text(selicAtual.toFixed(2) + '% a.a.', M + 10, y + 19);
      pdf.setFontSize(8); pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.text('CDI: ' + (bcbData?.cdi?.atual || 14.90).toFixed(2) + '%', W - M - 5, y + 19, { align: 'right' });
      y += 32;

      // Tabela de projeções Focus
      pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(10); pdf.text('Projeções por Ano', M, y); y += 6;
      const focusData = [];
      for (const ano of anosProjecao) {
        focusData.push([
          ano.toString(),
          (bcbData?.selic?.projecoes?.[ano] || '-') + '%',
          (bcbData?.ipca?.projecoes?.[ano] || '-') + '%',
          (bcbData?.pib?.projecoes?.[ano] || '-') + '%',
          'R$ ' + (bcbData?.cambio?.projecoes?.[ano] || '-'),
          (bcbData?.igpm?.projecoes?.[ano] || '-') + '%'
        ]);
      }
      pdf.autoTable({ startY: y, head: [['Ano', 'SELIC', 'IPCA', 'PIB', 'Câmbio', 'IGP-M']], body: focusData, ...ts });
      y = pdf.lastAutoTable.finalY + 12;

      // Projeções patrimoniais
      pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(11); pdf.text('Projeção Patrimonial 2025-2031', M, y); y += 10;
      const sw = (W - M * 2 - 6) / 3;
      [[projFinal.otimista, 'Otimista', GREEN], [projFinal.base, 'Base', CYAN], [projFinal.conservador, 'Conservador', [245, 158, 11]]].forEach((s, i) => {
        const x = M + i * (sw + 3);
        pdf.setFillColor(s[2][0], s[2][1], s[2][2]); pdf.roundedRect(x, y, sw, 28, 3, 3, 'F');
        pdf.setTextColor(WHITE[0], WHITE[1], WHITE[2]); pdf.setFontSize(8); pdf.text(s[1], x + 5, y + 9);
        pdf.setFontSize(14); pdf.setFont('helvetica', 'bold'); pdf.text(fmtK(s[0]), x + 5, y + 20);
      });
      y += 36;

      // Disclaimer
      pdf.setFillColor(25, 25, 35); pdf.roundedRect(M, y, W - M * 2, 20, 2, 2, 'F');
      pdf.setTextColor(GRAY[0], GRAY[1], GRAY[2]); pdf.setFontSize(7); pdf.setFont('helvetica', 'normal');
      pdf.text('Este relatório é informativo. Rentabilidade passada não garante resultados futuros. Investimentos estão sujeitos a riscos.', M + 5, y + 8);

      const tp = pdf.internal.getNumberOfPages();
      for (let i = 1; i <= tp; i++) { pdf.setPage(i); drawFooter(i, tp); }
      pdf.save('DAMA-Portfolio-' + (client.nome || 'Investidor') + '.pdf');
      showMsg('PDF gerado com sucesso!', 'success');
    } catch (e) { showMsg('Erro: ' + e.message); }
    setGenerating(false);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white font-sans">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-60 bg-gradient-to-b from-[#0f0f18] to-[#0a0a0f] border-r border-[#1f1f2e] p-5 flex flex-col">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/20">
            <span className="font-bold text-lg">D</span>
          </div>
          <div>
            <p className="font-bold text-white tracking-tight">DAMA</p>
            <p className="text-[10px] text-violet-400 tracking-widest">INVESTIMENTOS</p>
          </div>
        </div>
        
        <nav className="flex-1 space-y-1">
          {[
            ['dashboard', '📊', 'Dashboard'],
            ['carteira', '💎', 'Renda Fixa'],
            ['acoes', '📈', 'Ações'],
            ['fiis', '🏢', 'FIIs'],
            ['fundos', '🏦', 'Fundos'],
            ['config', '⚙️', 'Perfil'],
          ].map(([v, icon, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all duration-200 ${
                view === v 
                  ? 'bg-gradient-to-r from-violet-500/20 to-transparent text-violet-400 border-l-2 border-violet-500' 
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="text-lg">{icon}</span>
              <span className="font-medium">{label}</span>
            </button>
          ))}
        </nav>

        <button
          onClick={gerarPDF}
          disabled={!isValid || generating}
          className={`w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-300 ${
            isValid && !generating
              ? 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-lg shadow-violet-500/25'
              : 'bg-[#1a1a28] text-slate-600'
          }`}
        >
          {generating ? '⏳ Gerando...' : '📄 Gerar Relatório PDF'}
        </button>
      </aside>

      {/* Main Content */}
      <main className="ml-60 p-8">
        {msg.text && (
          <div className={`mb-6 p-4 rounded-xl text-sm border backdrop-blur-sm ${
            msg.type === 'success' 
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
              : 'bg-red-500/10 text-red-400 border-red-500/30'
          }`}>
            {msg.text}
          </div>
        )}

        {view === 'dashboard' && (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold text-white">Olá, {client.nome || 'Investidor'} 👋</h1>
                <p className="text-slate-400 text-sm mt-1">Aqui está o resumo do seu patrimônio</p>
              </div>
            </div>

            {/* Cards principais */}
            <div className="grid grid-cols-4 gap-4">
              {[
                ['Patrimônio Total', patrimonio, 'from-violet-600 to-purple-600', '💰'],
                ['Renda Fixa', totalRF, 'from-cyan-600 to-blue-600', '📊'],
                ['Renda Variável', totalAcoes + totalFIIs, 'from-emerald-600 to-green-600', '📈'],
                ['Fundos', totalFundos, 'from-amber-600 to-orange-600', '🏦'],
              ].map(([label, value, gradient, icon]) => (
                <div key={label} className="relative overflow-hidden rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-5">
                  <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${gradient}`} />
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-xl">{icon}</span>
                    <span className="text-slate-400 text-sm">{label}</span>
                  </div>
                  <p className="text-2xl font-bold text-white">{fmtK(value)}</p>
                </div>
              ))}
            </div>

            {/* Boletim Focus */}
            <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-5">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-white">📰 Boletim Focus - BCB</h3>
                <span className="text-xs text-slate-500">Fonte: Banco Central do Brasil</span>
              </div>
              
              {/* SELIC Atual em destaque */}
              <div className="mb-4 p-4 rounded-xl bg-gradient-to-r from-violet-500/20 to-purple-500/10 border border-violet-500/30">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-sm text-violet-300">SELIC META ATUAL</p>
                    <p className="text-3xl font-bold text-white">{bcbData?.selic?.atual?.toFixed(2) || '15.00'}% <span className="text-lg font-normal text-slate-400">a.a.</span></p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-400">CDI</p>
                    <p className="text-xl font-bold text-cyan-400">{bcbData?.cdi?.atual?.toFixed(2) || '14.90'}%</p>
                  </div>
                </div>
              </div>

              {/* Tabela de Projeções */}
              <div className="overflow-hidden rounded-xl border border-[#2d2d3d]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#1a1a28] text-slate-400 text-xs">
                      <th className="text-left p-3">Indicador</th>
                      {anosProjecao.map(ano => (
                        <th key={ano} className="text-center p-3">{ano}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['SELIC', 'selic', '%', 'text-violet-400'],
                      ['IPCA', 'ipca', '%', 'text-red-400'],
                      ['PIB', 'pib', '%', 'text-emerald-400'],
                      ['Câmbio', 'cambio', 'R$', 'text-amber-400'],
                      ['IGP-M', 'igpm', '%', 'text-cyan-400'],
                    ].map(([label, key, prefix, color]) => (
                      <tr key={key} className="border-t border-[#2d2d3d]">
                        <td className={`p-3 font-medium ${color}`}>{label}</td>
                        {anosProjecao.map(ano => (
                          <td key={ano} className="text-center p-3 text-slate-300">
                            {key === 'cambio' 
                              ? (bcbData?.[key]?.projecoes?.[ano] ? 'R$ ' + bcbData[key].projecoes[ano].toFixed(2) : '-')
                              : (bcbData?.[key]?.projecoes?.[ano] ? bcbData[key].projecoes[ano].toFixed(2) + '%' : '-')
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Gráficos */}
            <div className="grid grid-cols-3 gap-6">
              {/* Pizza */}
              <div className="col-span-1 rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-5">
                <h3 className="text-sm font-semibold text-slate-400 mb-4">Distribuição</h3>
                <div className="relative">
                  <ResponsiveContainer width="100%" height={180}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" stroke="none">
                        {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex items-center justify-center flex-col">
                    <p className="text-xs text-slate-500">Total</p>
                    <p className="text-lg font-bold">{fmtK(patrimonio)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 mt-4 justify-center">
                  {pieData.map((d, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                      <span className="text-xs text-slate-400">{d.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Evolução */}
              <div className="col-span-2 rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-5">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-semibold text-slate-400">Evolução Patrimonial</h3>
                  <div className="flex gap-3 text-xs">
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-violet-500" /> Carteira</span>
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-cyan-500" /> IBOV</span>
                    <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-emerald-500" /> CDI</span>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={HISTORICO}>
                    <defs>
                      <linearGradient id="colorCarteira" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="mes" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#1a1a28', border: '1px solid #2d2d3d', borderRadius: 12 }} />
                    <Area type="monotone" dataKey="carteira" stroke="#8b5cf6" strokeWidth={2} fill="url(#colorCarteira)" />
                    <Area type="monotone" dataKey="ibov" stroke="#06b6d4" strokeWidth={1.5} fill="none" />
                    <Area type="monotone" dataKey="cdi" stroke="#10b981" strokeWidth={1.5} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Métricas */}
            <div className="grid grid-cols-4 gap-4">
              {[
                ['Ativos Isentos', percIsento + '%', '🛡️'],
                ['Total de Ativos', totalAtivos, '📋'],
                ['Perfil', client.perfilRisco, '🎯'],
                ['Horizonte', client.horizonte, '⏱️'],
              ].map(([label, value, icon]) => (
                <div key={label} className="rounded-xl bg-[#12121a] border border-[#1f1f2e] p-4 flex items-center gap-3">
                  <span className="text-2xl">{icon}</span>
                  <div>
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="font-bold text-white">{value}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* B3 Tempo Real - Maiores Altas e Baixas */}
            <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-5">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-white">🔴 IBOV Tempo Real</h3>
                  <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-xs animate-pulse">LIVE</span>
                </div>
                {b3Data.timestamp && (
                  <span className="text-xs text-slate-500">Atualizado: {b3Data.timestamp}</span>
                )}
              </div>
              
              <div className="grid grid-cols-2 gap-6">
                {/* Maiores Altas */}
                <div>
                  <h4 className="text-sm font-medium text-emerald-400 mb-3 flex items-center gap-2">
                    <span className="text-lg">📈</span> Maiores Altas
                  </h4>
                  <div className="space-y-2">
                    {b3Data.altas.length > 0 ? b3Data.altas.map((item, i) => (
                      <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <div>
                          <span className="font-bold text-white">{item.ticker}</span>
                          <p className="text-xs text-slate-400 truncate max-w-[120px]">{item.nome}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-white">{fmt(item.preco)}</p>
                          <p className="text-sm font-bold text-emerald-400">+{item.variacao?.toFixed(2)}%</p>
                        </div>
                      </div>
                    )) : (
                      <p className="text-slate-500 text-sm">Carregando dados B3...</p>
                    )}
                  </div>
                </div>

                {/* Maiores Baixas */}
                <div>
                  <h4 className="text-sm font-medium text-red-400 mb-3 flex items-center gap-2">
                    <span className="text-lg">📉</span> Maiores Baixas
                  </h4>
                  <div className="space-y-2">
                    {b3Data.baixas.length > 0 ? b3Data.baixas.map((item, i) => (
                      <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                        <div>
                          <span className="font-bold text-white">{item.ticker}</span>
                          <p className="text-xs text-slate-400 truncate max-w-[120px]">{item.nome}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-white">{fmt(item.preco)}</p>
                          <p className="text-sm font-bold text-red-400">{item.variacao?.toFixed(2)}%</p>
                        </div>
                      </div>
                    )) : (
                      <p className="text-slate-500 text-sm">Carregando dados B3...</p>
                    )}
                  </div>
                </div>
              </div>
              
              <p className="text-xs text-slate-600 mt-4 text-center">
                Fonte: B3 S.A. - Brasil, Bolsa, Balcão | API Pública cotacao.b3.com.br
              </p>
            </div>
          </div>
        )}

        {view === 'carteira' && (
          <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">💎 Renda Fixa</h2>
              <button onClick={addRowRF} className="px-4 py-2 rounded-lg bg-violet-500/20 text-violet-400 text-sm hover:bg-violet-500/30 transition">+ Adicionar</button>
            </div>
            
            {/* Cabeçalho */}
            <div className="grid grid-cols-7 gap-3 mb-3 px-2 text-xs text-slate-500 font-medium">
              <div className="col-span-2">Produto</div>
              <div>Indexador</div>
              <div>Taxa</div>
              <div>Tributação</div>
              <div>Valor</div>
              <div></div>
            </div>

            <div className="space-y-3">
              {portfolio.map((item) => (
                <div key={item.id} className="grid grid-cols-7 gap-3 items-center">
                  <input 
                    type="text" 
                    value={item.produto} 
                    onChange={(e) => updateRowRF(item.id, 'produto', e.target.value.toUpperCase())} 
                    placeholder="CRA VALE 2030" 
                    className="col-span-2 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none transition" 
                  />
                  
                  {/* Dropdown Indexador */}
                  <select 
                    value={item.indexador} 
                    onChange={(e) => updateRowRF(item.id, 'indexador', e.target.value)} 
                    className="bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-3 py-3 text-sm text-white focus:border-violet-500 focus:outline-none transition"
                  >
                    {INDEXADORES.map(idx => (
                      <option key={idx} value={idx}>{idx}</option>
                    ))}
                  </select>

                  <input 
                    type="text" 
                    value={item.taxa} 
                    onChange={(e) => updateRowRF(item.id, 'taxa', e.target.value)} 
                    placeholder={item.indexador === 'PRE' ? '14.5' : item.indexador === '%CDI' ? '110' : '2.5'} 
                    className="bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none transition" 
                  />
                  
                  <select 
                    value={item.tributacao} 
                    onChange={(e) => updateRowRF(item.id, 'tributacao', e.target.value)} 
                    className={`rounded-xl px-3 py-3 text-sm font-medium border transition ${item.tributacao === 'ISENTO' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'}`}
                  >
                    <option value="ISENTO">ISENTO</option>
                    <option value="REGRESSIVA">REGRESSIVA</option>
                  </select>
                  
                  <input 
                    type="text" 
                    value={item.valor} 
                    onChange={(e) => updateRowRF(item.id, 'valor', e.target.value)} 
                    placeholder="100.000" 
                    className="bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white text-right placeholder-slate-500 focus:border-violet-500 focus:outline-none transition" 
                  />
                  
                  <button 
                    onClick={() => removeRowRF(item.id)} 
                    disabled={portfolio.length === 1} 
                    className="px-3 text-slate-500 hover:text-red-400 disabled:opacity-30 transition justify-self-center"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            
            <div className="mt-6 pt-6 border-t border-[#2d2d3d] flex justify-end items-center gap-3">
              <span className="text-slate-400">Total:</span>
              <span className="text-2xl font-bold text-violet-400">{fmt(totalRF)}</span>
            </div>
          </div>
        )}

        {view === 'acoes' && (
          <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">📈 Ações</h2>
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Cotações em tempo real via BRAPI
              </span>
            </div>
            <div className="flex gap-3 mb-6">
              <input type="text" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && addAcao()} placeholder="Digite qualquer ticker (ex: PETR4, MGLU3, BBAS3)" className="flex-1 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
              <input type="number" value={qtdAcao} onChange={(e) => setQtdAcao(e.target.value)} placeholder="Qtd" className="w-24 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white text-center focus:border-violet-500 focus:outline-none" />
              <button onClick={addAcao} className="px-6 py-3 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 rounded-xl text-sm font-medium transition-all">Buscar e Adicionar</button>
            </div>
            {acoes.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-[#2d2d3d]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#1a1a28] text-slate-400 text-xs">
                      <th className="text-left p-4">Ticker</th>
                      <th className="text-left">Empresa</th>
                      <th className="text-left">Setor</th>
                      <th className="text-right">Qtd</th>
                      <th className="text-right">Preço</th>
                      <th className="text-right">Var. Dia</th>
                      <th className="text-right">DY</th>
                      <th className="text-right">P/L</th>
                      <th className="text-right">Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {acoes.map((a) => (
                      <tr key={a.ticker} className="border-t border-[#2d2d3d] hover:bg-[#1a1a28] transition">
                        <td className="p-4">
                          <span className="font-bold text-cyan-400">{a.ticker}</span>
                        </td>
                        <td className="text-slate-300 max-w-[150px] truncate">{a.nome}</td>
                        <td className="text-slate-500 text-xs">{a.setor || '-'}</td>
                        <td className="text-right">{a.quantidade}</td>
                        <td className="text-right font-medium">{fmt(a.preco)}</td>
                        <td className={`text-right font-medium ${(a.vr || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {(a.vr || 0) >= 0 ? '+' : ''}{(a.vr || 0).toFixed(2)}%
                        </td>
                        <td className="text-right text-amber-400">{a.dy ? a.dy.toFixed(1) + '%' : '-'}</td>
                        <td className="text-right text-slate-400">{a.pl ? a.pl.toFixed(1) : '-'}</td>
                        <td className="text-right font-bold">{fmt(a.valorTotal)}</td>
                        <td className="pr-4">
                          <button onClick={() => setAcoes(acoes.filter(x => x.ticker !== a.ticker))} className="text-slate-500 hover:text-red-400 transition">✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#2d2d3d] bg-[#1a1a28]">
                      <td colSpan={8} className="p-4 text-right font-bold">TOTAL</td>
                      <td className="text-right font-bold text-cyan-400">{fmt(totalAcoes)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            {acoes.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <p className="text-4xl mb-4">📊</p>
                <p>Digite qualquer ticker da B3 para buscar cotação em tempo real</p>
                <p className="text-xs mt-2">Exemplos: PETR4, VALE3, ITUB4, WEGE3, MGLU3, RENT3...</p>
              </div>
            )}
          </div>
        )}

        {view === 'fiis' && (
          <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">🏢 Fundos Imobiliários</h2>
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Cotações em tempo real via BRAPI
              </span>
            </div>
            <div className="flex gap-3 mb-6">
              <input type="text" value={fiiTicker} onChange={(e) => setFiiTicker(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && addFII()} placeholder="Digite qualquer FII (ex: HGLG11, XPLG11, MXRF11)" className="flex-1 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
              <input type="number" value={qtdFii} onChange={(e) => setQtdFii(e.target.value)} placeholder="Qtd" className="w-24 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white text-center focus:border-violet-500 focus:outline-none" />
              <button onClick={addFII} className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 rounded-xl text-sm font-medium transition-all">Buscar e Adicionar</button>
            </div>
            {fiis.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-[#2d2d3d]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#1a1a28] text-slate-400 text-xs">
                      <th className="text-left p-4">Ticker</th>
                      <th className="text-left">Fundo</th>
                      <th className="text-right">Qtd</th>
                      <th className="text-right">Preço</th>
                      <th className="text-right">Var. Dia</th>
                      <th className="text-right">DY</th>
                      <th className="text-right">P/VP</th>
                      <th className="text-right">Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {fiis.map((f) => (
                      <tr key={f.ticker} className="border-t border-[#2d2d3d] hover:bg-[#1a1a28] transition">
                        <td className="p-4 font-bold text-emerald-400">{f.ticker}</td>
                        <td className="text-slate-300 max-w-[200px] truncate">{f.nome}</td>
                        <td className="text-right">{f.quantidade}</td>
                        <td className="text-right font-medium">{fmt(f.preco)}</td>
                        <td className={`text-right font-medium ${(f.vr || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {(f.vr || 0) >= 0 ? '+' : ''}{(f.vr || 0).toFixed(2)}%
                        </td>
                        <td className="text-right text-amber-400">{f.dy ? f.dy.toFixed(1) + '%' : '-'}</td>
                        <td className="text-right text-slate-400">{f.pvp ? f.pvp.toFixed(2) : '-'}</td>
                        <td className="text-right font-bold">{fmt(f.valorTotal)}</td>
                        <td className="pr-4">
                          <button onClick={() => setFiis(fiis.filter(x => x.ticker !== f.ticker))} className="text-slate-500 hover:text-red-400 transition">✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[#2d2d3d] bg-[#1a1a28]">
                      <td colSpan={7} className="p-4 text-right font-bold">TOTAL</td>
                      <td className="text-right font-bold text-emerald-400">{fmt(totalFIIs)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            {fiis.length === 0 && (
              <div className="text-center py-12 text-slate-500">
                <p className="text-4xl mb-4">🏢</p>
                <p>Digite qualquer FII da B3 para buscar cotação em tempo real</p>
                <p className="text-xs mt-2">Exemplos: HGLG11, XPLG11, MXRF11, KNCR11, KNRI11, BCFF11...</p>
              </div>
            )}
          </div>
        )}

        {view === 'fundos' && (
          <div className="rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-6">
            <h2 className="text-xl font-bold mb-6">🏦 Fundos de Investimento</h2>
            <div className="flex gap-3 mb-6">
              <input type="text" value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="CNPJ (ex: 97929213000134)" className="flex-1 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
              <input type="text" value={valorFundo} onChange={(e) => setValorFundo(e.target.value)} placeholder="Valor" className="w-32 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
              <button onClick={addFundo} className="px-6 py-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 rounded-xl text-sm font-medium transition-all">Buscar</button>
            </div>
            {fundos.length > 0 && (
              <div className="space-y-3">
                {fundos.map((f) => (
                  <div key={f.cnpj} className="rounded-xl bg-[#1a1a28] border border-[#2d2d3d] p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-amber-400">{f.nome}</p>
                        <p className="text-slate-500 text-xs mt-1">{f.classe} • {f.gestor}</p>
                      </div>
                      <button onClick={() => setFundos(fundos.filter(x => x.cnpj !== f.cnpj))} className="text-slate-500 hover:text-red-400 transition">✕</button>
                    </div>
                    <div className="grid grid-cols-4 gap-4 mt-4 text-sm">
                      <div><span className="text-slate-500">Mês:</span> <span className="text-emerald-400 font-medium">{pct(f.rentMes)}</span></div>
                      <div><span className="text-slate-500">Ano:</span> <span className="text-emerald-400 font-medium">{pct(f.rentAno)}</span></div>
                      <div><span className="text-slate-500">12M:</span> <span className="text-emerald-400 font-medium">{pct(f.rent12m)}</span></div>
                      <div><span className="text-slate-500">Valor:</span> <span className="font-bold">{fmt(f.valorInvestido)}</span></div>
                    </div>
                  </div>
                ))}
                <div className="flex justify-end pt-4 border-t border-[#2d2d3d]">
                  <span className="text-slate-400 mr-3">Total:</span>
                  <span className="text-2xl font-bold text-amber-400">{fmt(totalFundos)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'config' && (
          <div className="max-w-xl rounded-2xl bg-[#12121a] border border-[#1f1f2e] p-6">
            <h2 className="text-xl font-bold mb-6">⚙️ Perfil do Investidor</h2>
            <div className="space-y-4">
              <div>
                <label className="text-slate-400 text-sm">Nome Completo</label>
                <input type="text" value={client.nome} onChange={(e) => setClient(p => ({ ...p, nome: e.target.value }))} placeholder="João da Silva" className="w-full mt-2 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none transition" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-slate-400 text-sm">Idade</label>
                  <input type="number" value={client.idade} onChange={(e) => setClient(p => ({ ...p, idade: e.target.value }))} placeholder="35" className="w-full mt-2 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none transition" />
                </div>
                <div>
                  <label className="text-slate-400 text-sm">Perfil de Risco</label>
                  <select value={client.perfilRisco} onChange={(e) => setClient(p => ({ ...p, perfilRisco: e.target.value }))} className="w-full mt-2 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-white focus:border-violet-500 focus:outline-none transition">
                    <option>Conservador</option>
                    <option>Moderado</option>
                    <option>Arrojado</option>
                    <option>Agressivo</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-slate-400 text-sm">Horizonte de Investimento</label>
                <select value={client.horizonte} onChange={(e) => setClient(p => ({ ...p, horizonte: e.target.value }))} className="w-full mt-2 bg-[#1a1a28] border border-[#2d2d3d] rounded-xl px-4 py-3 text-white focus:border-violet-500 focus:outline-none transition">
                  <option>Curto Prazo</option>
                  <option>Médio Prazo</option>
                  <option>Longo Prazo</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

import { fetchAPI } from '../api.js';

// --- LÓGICA DO DASHBOARD DE RH INTELIGENTE ---

async function carregarDadosDashboard() {
    try {
        // 1. Buscar Funcionários Ativos
        const resFunc = await fetchAPI('/api/funcionarios');
        const funcionarios = await resFunc.json();
        const ativos = funcionarios.filter(f => f.status === 'Ativo');
        
        document.getElementById('dash-total-ativos').innerText = ativos.length;

        // Calcula Marmitas (Quem não come na empresa)
        const marmitas = ativos.filter(f => f.come_na_empresa === 0).length;
        document.getElementById('dash-marmitas-hoje').innerText = marmitas;

        // 2. Buscar Almoços de Hoje
        const hoje = new Date().toISOString().split('T')[0];
        const resAlmocos = await fetchAPI(`/api/almocos?data=${hoje}`);
        const almocos = await resAlmocos.json();

        // Filtra quem de fato tem permissão de comer na empresa
        const idsQueComemNaEmpresa = ativos.filter(f => f.come_na_empresa === 1).map(f => f.id);
        
        const presentesHoje = almocos.filter(a => a.consumiu === 1);
        const consumidosHoje = presentesHoje.filter(a => idsQueComemNaEmpresa.includes(a.funcionario_id)).length;
        document.getElementById('dash-almocos-hoje').innerText = consumidosHoje;

        // Faltas de Hoje (Quem tá no banco de dados de almoço com consumiu = 0)
        const faltasHoje = almocos.filter(a => a.consumiu === 0).length;
        document.getElementById('dash-faltas-hoje').innerText = faltasHoje;

        // 3. Cálculo de Custo Diário (Apenas Custo da Refeição - Fornecedor)
        const resConfig = await fetchAPI('/api/sistema/config');
        const configs = await resConfig.json();
        const precoAlmocoEmpresa = configs && configs.preco_almoco_empresa ? parseFloat(configs.preco_almoco_empresa) : 15.00;
        
        // Multiplica estritamente os almoços consumidos pelo valor cobrado pelo fornecedor
        const custoTotalDiario = consumidosHoje * precoAlmocoEmpresa;
        document.getElementById('dash-custo-diario').innerText = `R$ ${custoTotalDiario.toFixed(2).replace('.', ',')}`;

        // 4. Benefícios do Mês Atual
        const mesAtual = hoje.substring(0, 7);
        const resBen = await fetchAPI(`/api/beneficios?mes_referencia=${mesAtual}`);
        const beneficios = await resBen.json();
        const totalDinheiro = beneficios.reduce((acc, b) => acc + b.valor_total, 0);
        document.getElementById('dash-total-beneficios').innerText = `R$ ${totalDinheiro.toFixed(2)}`;

        // --- RENDERIZAÇÃO DOS 4 GRÁFICOS ---
        renderizarGraficoDietas(ativos);
        renderizarGraficoSetores(ativos);
        renderizarGraficoCustoVT(ativos);
        await renderizarGraficoSemana(idsQueComemNaEmpresa);

    } catch (error) {
        console.error("Erro ao carregar dashboard:", error);
    }
}

function renderizarGraficoDietas(ativos) {
    const dietas = { 'Padrão': 0, 'Fitness': 0, 'Sem Porco': 0, 'Sem Peixe': 0 };
    
    ativos.forEach(f => {
        if (f.come_na_empresa === 0) return; // Ignora marmitas
        if (f.dieta_fitness === 1) dietas['Fitness']++;
        else if (f.restricao_porco === 1) dietas['Sem Porco']++;
        else if (f.restricao_peixe === 1) dietas['Sem Peixe']++;
        else dietas['Padrão']++;
    });

    const ctx = document.getElementById('chartDietas').getContext('2d');
    if (window.myChartDietas) window.myChartDietas.destroy();

    window.myChartDietas = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(dietas),
            datasets: [{
                data: Object.values(dietas),
                backgroundColor: ['#f59e0b', '#10b981', '#ef4444', '#3b82f6']
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function renderizarGraficoSetores(ativos) {
    const contagem = {};
    ativos.forEach(f => contagem[f.setor] = (contagem[f.setor] || 0) + 1);

    const ctx = document.getElementById('chartSetores').getContext('2d');
    if (window.myChartSetores) window.myChartSetores.destroy();

    window.myChartSetores = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(contagem),
            datasets: [{
                data: Object.values(contagem),
                backgroundColor: ['#6366f1', '#ec4899', '#14b8a6', '#8b5cf6', '#f97316']
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

function renderizarGraficoCustoVT(ativos) {
    const custoPorSetor = {};
    ativos.forEach(f => {
        if (f.usa_vt === 1) {
            custoPorSetor[f.setor] = (custoPorSetor[f.setor] || 0) + f.valor_vt_diario;
        }
    });

    const ctx = document.getElementById('chartCustoVT').getContext('2d');
    if (window.myChartCustoVT) window.myChartCustoVT.destroy();

    window.myChartCustoVT = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(custoPorSetor),
            datasets: [{
                label: 'Custo Diário de VT (R$)',
                data: Object.values(custoPorSetor),
                backgroundColor: '#3b82f6',
                borderRadius: 4
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

async function renderizarGraficoSemana(idsQueComemNaEmpresa) {
    const datas = [];
    const promessas = [];
    
    // Gera os últimos 7 dias
    for(let i = 6; i >= 0; i--) {
        let d = new Date();
        d.setDate(d.getDate() - i);
        let strD = d.toISOString().split('T')[0];
        datas.push(strD.split('-').reverse().slice(0,2).join('/')); // Ex: 10/11
        
        promessas.push(fetchAPI(`/api/almocos?data=${strD}`).then(res => res.json()));
    }

    const resultadosDias = await Promise.all(promessas);
    const dadosConsumo = [];
    const dadosFaltas = [];

    resultadosDias.forEach(dia => {
        dadosConsumo.push(dia.filter(a => a.consumiu === 1 && idsQueComemNaEmpresa.includes(a.funcionario_id)).length);
        dadosFaltas.push(dia.filter(a => a.consumiu === 0).length);
    });

    const ctx = document.getElementById('chartAlmocosSemana').getContext('2d');
    if (window.myChartSemana) window.myChartSemana.destroy();

    window.myChartSemana = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: datas,
            datasets: [
                { label: 'Refeições Consumidas', data: dadosConsumo, backgroundColor: '#10b981', borderRadius: 4 },
                { label: 'Faltas/Ausências', data: dadosFaltas, backgroundColor: '#ef4444', borderRadius: 4 }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
    });
}

// Expõe a função
window.carregarDadosDashboard = carregarDadosDashboard;
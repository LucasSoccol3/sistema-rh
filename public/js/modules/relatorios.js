import { fetchAPI } from '../api.js';

// --- FUNÇÕES DE INTERFACE (MENU SUSPENSO DE SETORES) ---

window.toggleDropdownSetoresRelatorio = function() {
    const container = document.getElementById('relatorio-container-setores');
    if (container.style.display === 'none' || container.style.display === '') {
        container.style.display = 'flex'; 
    } else {
        container.style.display = 'none'; 
    }
};

window.atualizarLabelSetoresRelatorio = function(checkboxAlterado = null) {
    const checkboxes = document.querySelectorAll('.chk-setor-relatorio');
    const chkTodos = document.querySelector('.chk-setor-relatorio[value="TODOS"]');
    
    // Inteligência: Se clicou em "TODOS", desmarca os específicos. Se clicou em um específico, desmarca "TODOS".
    if (checkboxAlterado && checkboxAlterado.value === 'TODOS' && checkboxAlterado.checked) {
        checkboxes.forEach(chk => { if (chk.value !== 'TODOS') chk.checked = false; });
    } else if (checkboxAlterado && checkboxAlterado.value !== 'TODOS' && checkboxAlterado.checked) {
        if (chkTodos) chkTodos.checked = false;
    }

    // Conta quantos estão marcados para atualizar o texto na tela
    const marcados = Array.from(document.querySelectorAll('.chk-setor-relatorio:checked')).map(chk => chk.value);
    const label = document.getElementById('relatorio-select-label');
    
    if (marcados.length === 0) {
        if (chkTodos) chkTodos.checked = true; // Força marcar 'TODOS' se o usuário desmarcar tudo
        label.innerText = "Todos os Setores (Completo)";
    } else if (marcados.includes('TODOS')) {
        label.innerText = "Todos os Setores (Completo)";
    } else if (marcados.length === 1) {
        label.innerText = marcados[0]; // Mostra o nome do setor se for só 1
    } else {
        label.innerText = `${marcados.length} setores selecionados`; // Ex: "3 setores selecionados"
    }
};

// --- ANIMAÇÃO DOS CARDS DE SELEÇÃO ---
window.selecionarTipoRelatorio = function(tipo) {
    document.getElementById('tipoRelatorioFiltro').value = tipo;

    const cardInterno = document.getElementById('card-rel-interno');
    const cardContab = document.getElementById('card-rel-contabilidade');

    if(tipo === 'interno') {
        // Ativa o Interno
        cardInterno.style.border = '2px solid #10b981';
        cardInterno.style.background = 'rgba(16, 185, 129, 0.05)';
        cardInterno.querySelector('i').style.color = '#10b981';
        
        // Desativa a Contabilidade
        cardContab.style.border = '1px solid var(--border)';
        cardContab.style.background = 'var(--bg-input)';
        cardContab.querySelector('i').style.color = 'var(--text-muted)';
    } else {
        // Ativa a Contabilidade
        cardContab.style.border = '2px solid #f59e0b';
        cardContab.style.background = 'rgba(245, 158, 11, 0.05)';
        cardContab.querySelector('i').style.color = '#f59e0b';
        
        // Desativa o Interno
        cardInterno.style.border = '1px solid var(--border)';
        cardInterno.style.background = 'var(--bg-input)';
        cardInterno.querySelector('i').style.color = 'var(--text-muted)';
    }
};


// --- LÓGICA DE EXPORTAÇÃO DE RELATÓRIOS (CONTABILIDADE E RH) ---

async function gerarRelatorioExcel() {
    const mesFiltro = document.getElementById('mesRelatorioFiltro').value; 
    const tipoRelatorio = document.getElementById('tipoRelatorioFiltro') ? document.getElementById('tipoRelatorioFiltro').value : 'interno';
    
    // Captura os setores que o RH marcou nos checkboxes
    let setoresEscolhidos = ['TODOS']; 
    const chkMarcados = document.querySelectorAll('.chk-setor-relatorio:checked');
    if (chkMarcados.length > 0) {
        setoresEscolhidos = Array.from(chkMarcados).map(chk => chk.value);
    }
    
    if(!mesFiltro) {
        alert("Por favor, selecione um mês de referência antes de exportar.");
        return;
    }

    const btn = document.getElementById('btnExportarRelatorio');
    btn.innerHTML = `<i class="ph-bold ph-spinner ph-spin"></i> Processando Dados...`;
    btn.disabled = true;

    try {
        const [resFunc, resAlmocos, resBen, resConfig] = await Promise.all([
            fetchAPI('/api/funcionarios'),
            fetchAPI('/api/almocos'), 
            fetchAPI(`/api/beneficios?mes_referencia=${mesFiltro}`),
            fetchAPI('/api/sistema/config')
        ]);

        const funcionarios = await resFunc.json();
        const todosAlmocos = await resAlmocos.json();
        const beneficios = await resBen.json();
        const configs = await resConfig.json();

        const precoFunc = configs && configs.preco_almoco_funcionario ? parseFloat(configs.preco_almoco_funcionario) : 7.60;
        const almocosMes = todosAlmocos.filter(a => a.data.startsWith(mesFiltro) && a.consumiu === 1);

        const [ano, mes] = mesFiltro.split('-');
        const mesNomes = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
        const nomeMes = mesNomes[parseInt(mes) - 1];
        
        const complementoTitulo = tipoRelatorio === 'contabilidade' ? '(CONTABILIDADE)' : '(CONTROLE INTERNO)';
        const textoSetores = setoresEscolhidos.includes('TODOS') ? '' : `- FILTRADO: ${setoresEscolhidos.join(', ')}`;
        const tituloGeral = `RELAÇÃO DE VALORES PARA FOLHA DE PAGAMENTO - ${nomeMes} ${ano} ${complementoTitulo} ${textoSetores}`;

        const dadosPlanilha = [];

        // Montando as 4 linhas do cabeçalho complexo
        dadosPlanilha.push([tituloGeral]); 
        dadosPlanilha.push(["", "", "REFEIÇÃO", "VALE TRANSP.", "CONV. AMB. TITULAR", "", "CONV. AMB. DEPENDENTE", "", "CONV HOSP. TITULAR", "", "CONV HOSP. DEPENDENTE", "", "GOODCARD", "PROD. PANTANEIRO", ""]);
        dadosPlanilha.push(["NOME DO COLABORADOR", "SETOR", "VALOR", "VALOR", "VALOR FIXO", "VALOR", "VALOR FIXO", "VALOR", "VALOR FIXO", "VALOR", "VALOR FIXO", "VALOR", "VALOR", "VALOR", "LANÇAMENTOS"]);
        dadosPlanilha.push(["", "", "", "", "", "COPART.", "", "COPART.", "", "COPART.", "", "COPART.", "", "", "OUTROS"]);

        let totalFuncionariosExportados = 0;

        funcionarios.forEach(func => {
            // VERIFICAÇÃO DO FILTRO DE SETOR
            if (!setoresEscolhidos.includes('TODOS') && !setoresEscolhidos.includes(func.setor)) {
                return; 
            }

            const benFunc = beneficios.filter(b => b.funcionario_id === func.id);
            const almocosFunc = almocosMes.filter(a => a.funcionario_id === func.id);
            const qtdAlmocos = almocosFunc.length;
            
            if (func.status !== 'Ativo' && qtdAlmocos === 0 && benFunc.length === 0) {
                return; 
            }

            totalFuncionariosExportados++;

            let goodcard = 0, produtos = 0, outros = 0;
            let ambTitFixo = 0, ambTitCopart = 0;
            let ambDepFixo = 0, ambDepCopart = 0;
            let hospTitFixo = 0, hospTitCopart = 0;
            let hospDepFixo = 0, hospDepCopart = 0;

            benFunc.forEach(b => {
                const val = b.valor_total;
                switch(b.tipo_beneficio) {
                    case 'Goodcard': goodcard += val; break;
                    case 'Produtos Pantaneiro': produtos += val; break;
                    case 'Convênio Ambulatorial - Titular': ambTitFixo += val; break;
                    case 'Convênio Ambulatorial - Titular Copart': ambTitCopart += val; break;
                    case 'Convênio Ambulatorial - Dependente': ambDepFixo += val; break;
                    case 'Convênio Ambulatorial - Dependente Copart': ambDepCopart += val; break;
                    case 'Convênio Hospitalar - Titular': hospTitFixo += val; break;
                    case 'Convênio Hospitalar - Titular Copart': hospTitCopart += val; break;
                    case 'Convênio Hospitalar - Dependente': hospDepFixo += val; break;
                    case 'Convênio Hospitalar - Dependente Copart': hospDepCopart += val; break;
                    case 'Ajuda de Custo / Outros': outros += val; break;
                }
            });

            const descontoColaborador = qtdAlmocos * precoFunc;
            const fMoeda = (valor) => valor > 0 ? valor.toFixed(2).replace('.', ',') : '';

            let infoVT = '';
            if (func.usa_vt) {
                if (tipoRelatorio === 'contabilidade') {
                    infoVT = '6%'; 
                } else {
                    infoVT = fMoeda(func.valor_vt_diario || 0); 
                }
            }

            dadosPlanilha.push([
                func.nome,
                func.setor,
                fMoeda(descontoColaborador),
                infoVT,
                fMoeda(ambTitFixo),
                fMoeda(ambTitCopart),
                fMoeda(ambDepFixo),
                fMoeda(ambDepCopart),
                fMoeda(hospTitFixo),
                fMoeda(hospTitCopart),
                fMoeda(hospDepFixo),
                fMoeda(hospDepCopart),
                fMoeda(goodcard),
                fMoeda(produtos),
                fMoeda(outros)
            ]);
        });

        if(totalFuncionariosExportados === 0) { 
            alert("Nenhum funcionário encontrado para os filtros selecionados neste mês.");
            return;
        }

        // ==========================================
        // 3. CRIANDO A PLANILHA COM CÉLULAS MESCLADAS
        // ==========================================
        const worksheet = XLSX.utils.aoa_to_sheet(dadosPlanilha);

        worksheet['!cols'] = [
            { wch: 35 }, { wch: 15 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, 
            { wch: 18 }, { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 18 }, { wch: 12 }, 
            { wch: 12 }, { wch: 20 }, { wch: 18 }  
        ];

        worksheet['!merges'] = [
            { s: { r: 0, c: 0 }, e: { r: 0, c: 14 } }, // Título
            { s: { r: 1, c: 4 }, e: { r: 1, c: 5 } },  // Amb Titular
            { s: { r: 1, c: 6 }, e: { r: 1, c: 7 } },  // Amb Dependente
            { s: { r: 1, c: 8 }, e: { r: 1, c: 9 } },  // Hosp Titular
            { s: { r: 1, c: 10 }, e: { r: 1, c: 11 } } // Hosp Dependente
        ];

        const estiloTitulo = { font: { bold: true, sz: 14 }, alignment: { horizontal: "center", vertical: "center" } };
        const estiloCabecalho = { 
            font: { bold: true }, fill: { fgColor: { rgb: "E2EFDA" } }, 
            alignment: { horizontal: "center", vertical: "center" }, 
            border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } } 
        };
        const estiloDados = { border: { bottom: { style: "thin", color: { rgb: "D1D5DB" } } } };
        const estiloDadosCentro = { ...estiloDados, alignment: { horizontal: "center" } };

        const range = XLSX.utils.decode_range(worksheet['!ref']);
        for (let R = range.s.r; R <= range.e.r; ++R) {
            for (let C = range.s.c; C <= range.e.c; ++C) {
                const cellRef = XLSX.utils.encode_cell({ c: C, r: R });
                if (!worksheet[cellRef]) continue;

                if (R === 0) {
                    worksheet[cellRef].s = estiloTitulo;
                } else if (R >= 1 && R <= 3) {
                    worksheet[cellRef].s = estiloCabecalho;
                } else {
                    worksheet[cellRef].s = C >= 2 ? estiloDadosCentro : estiloDados;
                }
            }
        }

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Folha de Pagamento");
        
        const textoArquivo = setoresEscolhidos.includes('TODOS') ? 'Geral' : 'Filtrado';
        const nomeArquivo = tipoRelatorio === 'contabilidade' ? `Folha_CONTABILIDADE_${nomeMes}_${ano}_${textoArquivo}.xlsx` : `Folha_INTERNO_${nomeMes}_${ano}_${textoArquivo}.xlsx`;
        XLSX.writeFile(workbook, nomeArquivo);

    } catch (error) {
        console.error("Erro ao gerar relatório:", error);
        alert("Ocorreu um erro ao gerar a planilha. Verifique o console.");
    } finally {
        btn.innerHTML = `<i class="ph-bold ph-download-simple"></i> Gerar Planilha Excel`;
        btn.disabled = false;
    }
}

window.gerarRelatorioExcel = gerarRelatorioExcel;
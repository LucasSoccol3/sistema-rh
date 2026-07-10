// Importando o nosso "carteiro inteligente" que já sabe lidar com o Token (crachá de segurança)
import { fetchAPI } from '../api.js';

let beneficiosGlobais = [];
let funcionarioDetalheAtual = null;

// 1. CARREGAR E AGRUPAR OS DADOS NA TELA PRINCIPAL
window.carregarTelaBeneficios = async function() {
    const mesFiltro = document.getElementById('mesBeneficioFiltro').value;
    if (!mesFiltro) return;

    try {
        // Agora usamos o fetchAPI! Ele já coloca o token correto automaticamente
        const response = await fetchAPI(`/api/beneficios?mes_referencia=${mesFiltro}`);
        if (!response) return; // Se der erro de acesso, o fetchAPI já bloqueia
        
        beneficiosGlobais = await response.json();

        const tbody = document.getElementById('tabela-beneficios-body');
        if (!tbody) return; // Proteção extra caso a tabela não exista na tela
        
        tbody.innerHTML = '';

        if (beneficiosGlobais.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">Nenhum lançamento encontrado para este mês.</td></tr>`;
            return;
        }

        const agrupado = {};
        
        beneficiosGlobais.forEach(b => {
            if (!agrupado[b.funcionario_id]) {
                agrupado[b.funcionario_id] = { id: b.funcionario_id, nome: b.funcionario_nome, goodcard: 0, pantaneiro: 0, coparticipacoes: 0, outros: 0, vt: 0, total_mes: 0 };
            }

            const func = agrupado[b.funcionario_id];
            func.total_mes += b.valor_total;

            if (b.tipo_beneficio === 'Goodcard') func.goodcard += b.valor_total;
            else if (b.tipo_beneficio === 'Produtos Pantaneiro') func.pantaneiro += b.valor_total;
            else if (b.tipo_beneficio.includes('Coparticipação')) func.coparticipacoes += b.valor_total;
            else if (b.tipo_beneficio === 'Vale Transporte') func.vt += b.valor_total;
            else func.outros += b.valor_total;
        });

        Object.values(agrupado).sort((a,b) => a.nome.localeCompare(b.nome)).forEach(func => {
            const outros_e_vt = func.outros + func.vt; 
            
            tbody.innerHTML += `
                <tr>
                    <td style="font-weight: 500; color: var(--text-main);">${func.nome}</td>
                    <td>R$ ${func.goodcard.toFixed(2).replace('.', ',')}</td>
                    <td>R$ ${func.pantaneiro.toFixed(2).replace('.', ',')}</td>
                    <td>R$ ${func.coparticipacoes.toFixed(2).replace('.', ',')}</td>
                    <td>R$ ${outros_e_vt.toFixed(2).replace('.', ',')}</td>
                    <td style="font-weight: bold; color: #ef4444;">R$ ${func.total_mes.toFixed(2).replace('.', ',')}</td>
                    <td style="text-align: right;">
                        <button onclick="abrirDetalhesBeneficios(${func.id}, '${func.nome.replace(/'/g, "\\'")}')" class="btn-outline" style="padding: 6px 12px; display: inline-flex; align-items: center; justify-content: center;" title="Ver Lançamentos Individuais">
                            <i class="ph-bold ph-list-magnifying-glass"></i> Abrir Detalhes
                        </button>
                    </td>
                </tr>
            `;
        });
    } catch (error) { 
        console.error("Erro ao carregar a tela de benefícios:", error); 
    }
}

// 2. ABRIR JANELINHA DE DETALHES DO FUNCIONÁRIO
window.abrirDetalhesBeneficios = async function(funcId, funcNome) {
    funcionarioDetalheAtual = { id: funcId, nome: funcNome };
    document.getElementById('detalhes-funcionario-nome').innerText = `Lançamentos de: ${funcNome}`;
    atualizarTabelaDetalhes(funcId);
    
    // Mostra a janela
    document.getElementById('modal-detalhes-beneficios').style.display = 'flex';
    
    // Limpa o campo primeiro para não mostrar o valor do funcionário anterior
    document.getElementById('config-valor-vt').value = '';
    
    // MÁGICA: Vai ao banco de dados buscar a tarifa exata deste funcionário e preenche na tela!
    try {
        const resp = await fetchAPI(`/api/funcionarios/${funcId}`);
        if (resp && resp.ok) {
            const func = await resp.json();
            document.getElementById('config-valor-vt').value = func.valor_vt_diario || '0.00';
        }
    } catch (e) { 
        console.error("Erro ao buscar tarifa do funcionário:", e); 
    }
};

// 2.1 SALVAR NOVA TARIFA DE VT A PARTIR DA TELA DE DETALHES
window.salvarConfigVT = async function() {
    if (!funcionarioDetalheAtual) return;
    
    const novoValor = document.getElementById('config-valor-vt').value;
    const valorNumerico = novoValor ? parseFloat(novoValor.toString().replace(',', '.')) : 0;
    
    try {
        // 1. Busca todos os dados atuais do funcionário para não apagar nada sem querer
        const resp = await fetchAPI(`/api/funcionarios/${funcionarioDetalheAtual.id}`);
        if (!resp || !resp.ok) return;
        const func = await resp.json();
        
        // 2. Atualiza apenas o valor do VT
        func.valor_vt_diario = valorNumerico;
        
        // 3. Envia de volta para o banco de dados
        const putResp = await fetchAPI(`/api/funcionarios/${funcionarioDetalheAtual.id}`, {
            method: 'PUT',
            body: JSON.stringify(func)
        });
        
        if (putResp && putResp.ok) {
            alert("Tarifa de Vale Transporte atualizada com sucesso no cadastro do funcionário!");
        } else {
            alert("Erro ao atualizar a tarifa.");
        }
    } catch (e) {
        alert("Erro de comunicação com o servidor.");
    }
};

// 3. PREENCHER LISTA DE DETALHES INDIVIDUAIS (LAYOUT PREMIUM COM SUBGRUPOS EM SANFONA)
function atualizarTabelaDetalhes(funcId) {
    const container = document.getElementById('lista-detalhes-body');
    if (!container) return;
    
    // Injeta estilos locais para controlar a rotação suave da setinha nativa do HTML
    container.innerHTML = `
        <style>
            #lista-detalhes-body details summary::-webkit-details-marker { display: none; }
            #lista-detalhes-body details summary { list-style: none; }
            #lista-detalhes-body details[open] summary .ph-caret-down { transform: rotate(180deg); }
            #lista-detalhes-body details summary .ph-caret-down { transition: transform 0.2s ease; }
        </style>
    `;
    
    const registros = beneficiosGlobais.filter(b => b.funcionario_id === funcId);
    
    if (registros.length === 0) {
        container.innerHTML += `<div style="text-align: center; padding: 40px 20px; color: var(--text-muted); background: var(--bg-input); border-radius: 8px; border: 1px dashed var(--border); font-size: 14px;">Nenhum lançamento registrado neste mês.</div>`;
        return;
    }

    // 1. Definição dos 6 Subgrupos com suas respectivas identidades visuais
    const grupos = {
        vt: { nome: "Vale Transporte", icone: "ph-bus", corBg: "rgba(14, 165, 233, 0.1)", corTexto: "#0ea5e9", itens: [], total: 0 },
        goodcard: { nome: "Cartão Goodcard", icone: "ph-credit-card", corBg: "rgba(16, 185, 129, 0.1)", corTexto: "#10b981", itens: [], total: 0 },
        pantaneiro: { nome: "Produtos Pantaneiro", icone: "ph-package", corBg: "rgba(245, 158, 11, 0.1)", corTexto: "#f59e0b", itens: [], total: 0 },
        ambulatorial: { nome: "Convênio Ambulatorial", icone: "ph-heartbeat", corBg: "rgba(225, 29, 72, 0.1)", corTexto: "#e11d48", itens: [], total: 0 },
        hospitalar: { nome: "Convênio Hospitalar", icone: "ph-first-aid", corBg: "rgba(219, 39, 119, 0.1)", corTexto: "#db2777", itens: [], total: 0 },
        outros: { nome: "Outros / Ajuda de Custo", icone: "ph-wallet", corBg: "rgba(139, 92, 246, 0.1)", corTexto: "#8b5cf6", itens: [], total: 0 }
    };

    // 2. Classificação matemática: Distribui cada lançamento para o seu grupo correto
    registros.forEach(r => {
        let chave = 'outros';
        if (r.tipo_beneficio === 'Vale Transporte') chave = 'vt';
        else if (r.tipo_beneficio === 'Goodcard') chave = 'goodcard';
        else if (r.tipo_beneficio === 'Produtos Pantaneiro') chave = 'pantaneiro';
        else if (r.tipo_beneficio.includes('Ambulatorial')) chave = 'ambulatorial';
        else if (r.tipo_beneficio.includes('Hospitalar')) chave = 'hospitalar';
        
        grupos[chave].itens.push(r);
        grupos[chave].total += r.valor_total;
    });

    // 3. Renderização Dinâmica: Monta as sanfonas na tela
    Object.values(grupos).forEach(g => {
        // Se o grupo não possuir itens para este colaborador, ele não é exibido (Tela Limpa!)
        if (g.itens.length === 0) return; 

        let subItensHtml = '';

        // Varre os lançamentos internos deste subgrupo específico
        g.itens.forEach(r => {
            let dataFormatada = '-';
            if (r.data_lancamento) {
                try { dataFormatada = new Date(r.data_lancamento).toLocaleDateString('pt-BR'); } 
                catch(e) { dataFormatada = r.data_lancamento; }
            }

            // ✂️ MÁGICA DA LIMPEZA TEXTUAL: Remove os prefixos longos e repetitivos
            let subNome = r.tipo_beneficio;
            if (r.tipo_beneficio.includes('Convênio Ambulatorial - ')) {
                subNome = r.tipo_beneficio.replace('Convênio Ambulatorial - ', '');
                if (subNome === 'Titular') subNome = '👤 Titular (Fixo)';
                if (subNome === 'Titular Copart') subNome = '👤 Titular (Coparticipação)';
                if (subNome === 'Dependente') subNome = '👥 Dependente (Fixo)';
                if (subNome === 'Dependente Copart') subNome = '👥 Dependente (Coparticipação)';
            } else if (r.tipo_beneficio.includes('Convênio Hospitalar - ')) {
                subNome = r.tipo_beneficio.replace('Convênio Hospitalar - ', '');
                if (subNome === 'Titular') subNome = '👤 Titular (Fixo)';
                if (subNome === 'Titular Copart') subNome = '👤 Titular (Coparticipação)';
                if (subNome === 'Dependente') subNome = '👥 Dependente (Fixo)';
                if (subNome === 'Dependente Copart') subNome = '👥 Dependente (Coparticipação)';
            }

            const extraTexto = (r.tipo_beneficio === 'Vale Transporte') ? ` (${r.dias_uteis} dias úteis)` : '';
            const valorFormatado = `R$ ${r.valor_total.toFixed(2).replace('.', ',')}`;

            // Layout compacto para as linhas internas do subgrupo
            subItensHtml += `
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: var(--bg-body); border-radius: 8px; border: 1px solid var(--border); font-size: 13px;">
                    <div style="display: flex; flex-direction: column; gap: 1px;">
                        <span style="font-weight: 500; color: var(--text-main);">${subNome}${extraTexto}</span>
                        <small style="color: var(--text-muted); font-size: 11px;">Data: ${dataFormatada}</small>
                    </div>
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <span style="font-weight: 600; color: var(--text-main);">${valorFormatado}</span>
                        <div style="display: flex; gap: 4px;">
                            <button onclick="editarBeneficioDetalhe(${r.id})" class="btn-outline" style="padding: 4px 6px; color: #0ea5e9; border-color: rgba(14, 165, 233, 0.2); background: transparent; height: 28px; display: flex; align-items: center;" title="Editar">
                                <i class="ph-bold ph-pencil-simple" style="font-size: 14px;"></i>
                            </button>
                            <button onclick="excluirBeneficioDetalhe(${r.id})" class="btn-outline" style="padding: 4px 6px; color: #ef4444; border-color: rgba(239, 68, 68, 0.2); background: transparent; height: 28px; display: flex; align-items: center;" title="Excluir">
                                <i class="ph-bold ph-trash" style="font-size: 14px;"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });

        // Injeta o Bloco Sanfona (details/summary) nativo, leve e ultra moderno
        container.innerHTML += `
            <details style="background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; margin-bottom: 10px; transition: all 0.2s ease;">
                <summary style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; cursor: pointer; list-style: none; user-select: none;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="width: 36px; height: 36px; border-radius: 50%; background: ${g.corBg}; color: ${g.corTexto}; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">
                            <i class="ph-bold ${g.icone}"></i>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 1px;">
                            <strong style="color: var(--text-main); font-size: 14px; font-weight: 600;">${g.nome}</strong>
                            <small style="color: var(--text-muted); font-size: 11px;">${g.itens.length} lançamento(s)</small>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <span style="font-weight: 700; font-size: 15px; color: var(--text-main);">
                            R$ ${g.total.toFixed(2).replace('.', ',')}
                        </span>
                        <i class="ph-bold ph-caret-down" style="color: var(--text-muted); font-size: 14px;"></i>
                    </div>
                </summary>
                
                <div style="padding: 4px 14px 14px 14px; display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--border); background: rgba(0, 0, 0, 0.01);">
                    ${subItensHtml}
                </div>
            </details>
        `;
    });
}

// 4. EXCLUIR LANÇAMENTO
window.excluirBeneficioDetalhe = async function(id) {
    if (!confirm("Tem certeza que deseja excluir este lançamento?")) return;
    try {
        const response = await fetchAPI(`/api/beneficios/${id}`, { method: 'DELETE' });
        if (response && response.ok) {
            await window.carregarTelaBeneficios(); 
            atualizarTabelaDetalhes(funcionarioDetalheAtual.id);
        }
    } catch (error) { console.error("Erro ao excluir:", error); }
};

// ABRIR EDIÇÃO DO LANÇAMENTO
window.editarBeneficioDetalhe = async function(id) {
    // Acha os dados do lançamento na nossa lista global
    const registro = beneficiosGlobais.find(b => b.id === id);
    if (!registro) return;

    // Fecha a janela de detalhes e abre a do formulário
    document.getElementById('modal-detalhes-beneficios').style.display = 'none';
    await window.abrirModalBeneficio(); 
    
    // Muda o título para indicar que é edição
    document.querySelector('#modal-beneficio .modal-header h2').innerText = 'Editar Lançamento';
    
    // Preenche os campos invisíveis e visíveis
    document.getElementById('ben-id').value = registro.id;
    document.getElementById('ben-funcionario').value = registro.funcionario_id;
    document.getElementById('ben-tipo').value = registro.tipo_beneficio;
    document.getElementById('ben-mes').value = registro.mes_referencia;
    
    window.toggleCamposBeneficio(); 
    
    // Preenche os valores dependendo do tipo
    if (registro.tipo_beneficio === 'Vale Transporte') {
        document.getElementById('ben-tarifa-vt').value = registro.valor_vt_diario;
        document.getElementById('ben-dias-uteis').value = registro.dias_uteis;
    } else {
        document.getElementById('ben-valor').value = registro.valor_total;
    }
};

// 5. BUSCAR TARIFA DO VALE TRANSPORTE
window.buscarTarifaPadraoVT = async function() {
    const funcId = document.getElementById('ben-funcionario').value;
    const tipo = document.getElementById('ben-tipo').value;
    
    if (!funcId || tipo !== 'Vale Transporte') return;

    try {
        const resp = await fetchAPI(`/api/funcionarios/${funcId}`);
        if (resp && resp.ok) {
            const func = await resp.json();
            document.getElementById('ben-tarifa-vt').value = func.valor_vt_diario || '0.00';
        }
    } catch (e) { console.error("Erro ao buscar tarifa:", e); }
};

// 6. ALTERNAR CAIXAS (Formulário)
window.toggleCamposBeneficio = function() {
    const tipo = document.getElementById('ben-tipo').value;
    const divValor = document.getElementById('div-ben-valor');
    const divVtEspecifico = document.getElementById('div-ben-vt-especifico');
    const divDescricao = document.getElementById('div-ben-descricao'); // A nossa nova caixa!
    
    const inputValor = document.getElementById('ben-valor');
    const inputTarifa = document.getElementById('ben-tarifa-vt');
    const inputDias = document.getElementById('ben-dias-uteis');
    const inputDescricao = document.getElementById('ben-descricao');

    // Esconde a caixa de descrição por padrão
    if (divDescricao) {
        divDescricao.style.display = 'none';
        if (inputDescricao) inputDescricao.required = false;
    }

    if (tipo === 'Vale Transporte') {
        divValor.style.display = 'none';
        inputValor.required = false;
        
        divVtEspecifico.style.display = 'flex';
        inputTarifa.required = true;
        inputDias.required = true;

        window.buscarTarifaPadraoVT();
    } else {
        divValor.style.display = 'block';
        inputValor.required = true;
        
        divVtEspecifico.style.display = 'none';
        inputTarifa.required = false;
        inputDias.required = false;

        // Se for Ajuda de Custo, mostra a caixinha roxa!
        if (tipo === 'Ajuda de Custo / Outros' && divDescricao) {
            divDescricao.style.display = 'block';
            if (inputDescricao) inputDescricao.required = true;
        }
    }
};

// 7. ABRIR E FECHAR MODAL
window.abrirModalBeneficio = async function() {
    document.getElementById('form-beneficio').reset();
    document.getElementById('ben-id').value = ''; 
    document.querySelector('#modal-beneficio .modal-header h2').innerText = 'Lançar Benefício / Desconto';
    window.toggleCamposBeneficio(); 
    
    const mesTela = document.getElementById('mesBeneficioFiltro').value;
    if (mesTela) document.getElementById('ben-mes').value = mesTela;

    try {
        const response = await fetchAPI('/api/funcionarios');
        if(!response) return;
        
        const funcionarios = await response.json();
        
        const select = document.getElementById('ben-funcionario');
        select.innerHTML = '<option value="">Selecione...</option>';
        funcionarios.filter(f => f.status === 'Ativo').sort((a,b) => a.nome.localeCompare(b.nome)).forEach(f => {
            select.innerHTML += `<option value="${f.id}">${f.nome} (${f.setor})</option>`;
        });
        
        document.getElementById('modal-beneficio').style.display = 'flex';
    } catch (error) { console.error("Erro ao abrir modal:", error); }
};

window.fecharModalBeneficio = function() {
    document.getElementById('modal-beneficio').style.display = 'none';
};

window.abrirModalBeneficioAPartirDeDetalhes = function() {
    document.getElementById('modal-detalhes-beneficios').style.display = 'none';
    window.abrirModalBeneficio();
    setTimeout(() => {
        const select = document.getElementById('ben-funcionario');
        if (select && funcionarioDetalheAtual) {
            select.value = funcionarioDetalheAtual.id;
            window.buscarTarifaPadraoVT();
        }
    }, 300);
};

// 8. ENVIAR DADOS (Salvar)
window.salvarBeneficio = async function(e) {
    e.preventDefault();
    
    const id = document.getElementById('ben-id').value; 
    const inputValor = document.getElementById('ben-valor').value;
    const inputTarifa = document.getElementById('ben-tarifa-vt').value;
    
    const rawValor = inputValor ? inputValor.toString().replace(',', '.') : '0';
    const rawTarifa = inputTarifa ? inputTarifa.toString().replace(',', '.') : '0';

    // A LÓGICA DE JUNTAR OS TEXTOS
    let tipoFinal = document.getElementById('ben-tipo').value;
    if (tipoFinal === 'Ajuda de Custo / Outros') {
        const descInput = document.getElementById('ben-descricao');
        if (descInput && descInput.value) {
            tipoFinal = `Ajuda de Custo / Outros - ${descInput.value}`;
        }
    }

    const payload = {
        funcionario_id: document.getElementById('ben-funcionario').value,
        tipo_beneficio: tipoFinal,
        valor_total: parseFloat(rawValor) || 0,
        valor_vt_diario: parseFloat(rawTarifa) || 0,
        dias_uteis: parseInt(document.getElementById('ben-dias-uteis').value) || 0,
        mes_referencia: document.getElementById('ben-mes').value,
        registrado_por: sessionStorage.getItem('userName') || 'Sistema'
    };

    const btn = e.target.querySelector('button[type="submit"]');
    const textoOriginalBtn = btn.innerHTML;
    btn.innerHTML = `Salvando...`;
    btn.disabled = true;

    try {
        const metodo = id ? 'PUT' : 'POST';
        const url = id ? `/api/beneficios/${id}` : '/api/beneficios';
        
        const response = await fetchAPI(url, {
            method: metodo,
            body: JSON.stringify(payload)
        });

        if (response && response.ok) {
            window.fecharModalBeneficio();
            document.getElementById('mesBeneficioFiltro').value = payload.mes_referencia;
            await window.carregarTelaBeneficios();
        } else {
            alert("Erro ao salvar benefício.");
        }
    } catch (error) { 
        alert("Erro de conexão."); 
    } finally { 
        btn.innerHTML = textoOriginalBtn; 
        btn.disabled = false; 
    }
};
// Configuração inicial quando a página carrega
document.addEventListener('DOMContentLoaded', () => {
    const inputMes = document.getElementById('mesBeneficioFiltro');
    if (inputMes && !inputMes.value) {
        const hoje = new Date();
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        inputMes.value = `${ano}-${mes}`;
    }
});

// FUNÇÃO DE FILTRO
window.filtrarBeneficios = function() {
    const input = document.getElementById('searchBeneficios').value.toLowerCase();
    const linhas = document.querySelectorAll('#tabela-beneficios-body tr');
    linhas.forEach(linha => {
        if (linha.cells.length < 2) return; 
        const nome = linha.cells[0].innerText.toLowerCase();
        linha.style.display = nome.includes(input) ? '' : 'none';
    });
};

// ========================================================
// 🤖 AUTOMAÇÃO 1: CLONAR O MÊS ANTERIOR
// ========================================================
window.clonarMesAnterior = async function() {
    // 1. Descobrir qual é o mês que está na tela (ex: 2024-11)
    const mesAtual = document.getElementById('mesBeneficioFiltro').value;
    if (!mesAtual) {
        alert("Selecione primeiro o mês de referência que deseja preencher.");
        return;
    }

    // 2. Matemática das datas para descobrir qual foi o mês passado
    const partes = mesAtual.split('-'); // Separa "2024" e "11"
    let ano = parseInt(partes[0]);
    let mes = parseInt(partes[1]);

    if (mes === 1) { // Se for Janeiro (1), o mês passado é Dezembro (12) do ano anterior
        mes = 12;
        ano = ano - 1;
    } else {
        mes = mes - 1; // Senão, é só subtrair 1 mês normal
    }
    
    // Adiciona o zero à esquerda se for mês de 1 a 9 (ex: "09")
    const mesPassadoStr = `${ano}-${String(mes).padStart(2, '0')}`;

    // 3. Pergunta de segurança para não fazer asneiras sem querer
    if(!confirm(`Isto vai copiar TODOS os benefícios de ${mesPassadoStr} para ${mesAtual}.\nOs funcionários inativos serão ignorados automaticamente.\n\nDeseja continuar?`)) {
        return;
    }

    try {
        // 4. Chama o nosso robô do Backend!
        const response = await fetchAPI('/api/beneficios/clonar', {
            method: 'POST',
            body: JSON.stringify({
                mes_origem: mesPassadoStr,
                mes_destino: mesAtual,
                registrado_por: sessionStorage.getItem('userName') || 'Sistema'
            })
        });

        const data = await response.json();
        
        if (response && response.ok) {
            alert(data.mensagem);
            await window.carregarTelaBeneficios(); // Recarrega a tabela para mostrar a magia
        } else {
            alert(data.erro || "Erro ao clonar benefícios.");
        }
    } catch (error) {
        alert("Erro de comunicação com o servidor.");
    }
}

// ========================================================
// 🤖 AUTOMAÇÃO 2: LANÇAMENTO EM LOTE (CHECKBOX)
// ========================================================

// 1. ABRIR JANELA E CARREGAR A LISTA
window.abrirModalLote = async function() {
    const mesTela = document.getElementById('mesBeneficioFiltro').value;
    document.getElementById('lote-mes').value = mesTela;
    
    // 1. Limpeza de campos para garantir que a janela abre "zerada"
    document.getElementById('lote-valor').value = '';
    if(document.getElementById('lote-dias')) document.getElementById('lote-dias').value = '';
    if(document.getElementById('lote-busca-texto')) document.getElementById('lote-busca-texto').value = '';
    
    // 2. O SEGREDO: Força o seletor a voltar para o padrão (Vale Transporte) e roda a função que troca as caixas!
    document.getElementById('lote-tipo').value = 'Vale Transporte';
    window.toggleCamposLote();
    
    try {
        const response = await fetchAPI('/api/funcionarios');
        const funcionarios = await response.json();
        
        const ativos = funcionarios.filter(f => f.status === 'Ativo').sort((a,b) => a.nome.localeCompare(b.nome));
        const setoresUnicos = [...new Set(ativos.map(f => f.setor || 'Sem Setor'))].sort();
        
        // RESET DO DROPDOWN CUSTOMIZADO (Garante que abre fechado e limpo)
        document.getElementById('lote-container-setores').style.display = 'none';
        document.getElementById('lote-select-label').innerText = "Todos os Setores";

        const containerSetores = document.getElementById('lote-container-setores');
        containerSetores.innerHTML = '';
        
        // Injeta os setores um debaixo do outro de forma vertical
        setoresUnicos.forEach(setor => {
            containerSetores.innerHTML += `
                <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; padding: 6px 4px; font-size: 14px; color: var(--text-main); user-select: none; border-bottom: 1px solid rgba(255,255,255,0.02);">
                    <input type="checkbox" class="chk-setor-filtro" value="${setor}" onchange="filtrarLotePorSetores()" style="width: 16px; height: 16px; cursor: pointer;">
                    <span>${setor}</span>
                </label>
            `;
        });

        const divLista = document.getElementById('lista-lote-funcionarios');
        divLista.innerHTML = '';
        
        ativos.forEach(f => {
            const setorReal = f.setor || 'Sem Setor';
            divLista.innerHTML += `
                <div class="item-lote-func" data-setor="${setorReal}" style="padding: 8px; border-bottom: 1px solid var(--border); display: flex; align-items: center; gap: 10px;">
                    <input type="checkbox" class="chk-lote" value="${f.id}" style="width: 18px; height: 18px; cursor: pointer;">
                    <div style="display: flex; flex-direction: column;">
                        <span style="font-weight: 500;">${f.nome}</span>
                        <span style="font-size: 11px; color: var(--text-muted);">${setorReal}</span>
                    </div>
                </div>
            `;
        });

        document.getElementById('modal-lote').style.display = 'flex';
    } catch (e) {
        console.error("Erro ao carregar lista para lote", e);
    }
};

// 2. FILTRO INTELIGENTE MULTI-SETOR
window.filtrarLotePorSetores = function() {
    // 1. Recolhe os setores marcados
    const caixinhasMarcadas = document.querySelectorAll('.chk-setor-filtro:checked');
    const setoresSelecionados = Array.from(caixinhasMarcadas).map(chk => chk.value);
    
    // 2. Atualiza o texto do botão de setores
    const label = document.getElementById('lote-select-label');
    if (setoresSelecionados.length === 0) {
        label.innerText = "Todos os Setores";
    } else if (setoresSelecionados.length === 1) {
        label.innerText = setoresSelecionados[0]; 
    } else {
        label.innerText = `${setoresSelecionados.length} setores selecionados`; 
    }

    // 3. NOVO: Recolhe o texto que o utilizador digitou na barra de pesquisa
    const textoBusca = document.getElementById('lote-busca-texto') 
        ? document.getElementById('lote-busca-texto').value.toLowerCase() 
        : '';

    // 4. Aplica os DOIS filtros na lista de funcionários em baixo
    const itens = document.querySelectorAll('.item-lote-func');
    
    itens.forEach(item => {
        const setorDoFuncionario = item.getAttribute('data-setor');
        // Vai procurar o nome do funcionário dentro do HTML dele
        const nomeDoFuncionario = item.querySelector('span[style*="font-weight: 500"]').innerText.toLowerCase();
        
        // A MÁGICA: Passa no Setor? E passa no Texto?
        const passaNoSetor = (setoresSelecionados.length === 0 || setoresSelecionados.includes(setorDoFuncionario));
        const passaNoTexto = (textoBusca === '' || nomeDoFuncionario.includes(textoBusca));

        // Se passar em ambos os testes, o funcionário aparece
        if (passaNoSetor && passaNoTexto) {
            item.style.display = 'flex'; 
        } else {
            item.style.display = 'none'; 
            item.querySelector('.chk-lote').checked = false; // Tira o visto por segurança de quem foi escondido
        }
    });
};

// 3. MARCAR TODOS VISÍVEIS
window.marcarTodosLote = function() {
    const visiveis = Array.from(document.querySelectorAll('.item-lote-func')).filter(item => item.style.display !== 'none');
    if(visiveis.length === 0) return;
    const primeiraCaixa = visiveis[0].querySelector('.chk-lote');
    const novoEstado = !primeiraCaixa.checked;
    
    visiveis.forEach(item => {
        item.querySelector('.chk-lote').checked = novoEstado;
    });
}

// 4. ALTERNAR CAIXA DE DESCRIÇÃO E DIAS ÚTEIS (LOTE)
window.toggleCamposLote = function() {
    const tipo = document.getElementById('lote-tipo').value;
    const divDescricao = document.getElementById('div-lote-descricao');
    const divValorPadrao = document.getElementById('div-lote-valor-padrao');
    const divDiasUteis = document.getElementById('div-lote-dias-uteis');
    
    // 1º Passo: Resetar e esconder tudo primeiro
    if (divDescricao) {
        divDescricao.style.display = 'none';
        document.getElementById('lote-descricao').value = ''; 
    }
    if (divValorPadrao && divDiasUteis) {
        divValorPadrao.style.display = 'block'; // Mostra o valor por padrão
        divDiasUteis.style.display = 'none';    // Esconde os dias
        document.getElementById('lote-dias').value = '';
    }

    // 2º Passo: Regras de Exceção
    if (tipo === 'Vale Transporte') {
        // Se for VT: Esconde o Valor (R$) e mostra os Dias Úteis azuis
        if (divValorPadrao && divDiasUteis) {
            divValorPadrao.style.display = 'none';
            divDiasUteis.style.display = 'block';
            document.getElementById('lote-valor').value = ''; // Limpa o valor para não atrapalhar
            if(document.getElementById('lote-busca-texto')) document.getElementById('lote-busca-texto').value = '';
        }
    } else if (tipo === 'Ajuda de Custo / Outros') {
        // Se for Ajuda de custo, liga a caixa roxa de descrição
        if (divDescricao) {
            divDescricao.style.display = 'block';
        }
    }
};

// 5. SALVAR O LOTE
window.salvarLote = async function() {
    let tipo = document.getElementById('lote-tipo').value;
    const valor = document.getElementById('lote-valor').value;
    const dias = document.getElementById('lote-dias').value;
    const mes = document.getElementById('lote-mes').value;
    
    // Validação Inteligente: Pede valor normal ou pede dias se for VT
    if (tipo === 'Vale Transporte') {
        if (!dias || parseInt(dias) <= 0) {
            alert("Por favor, introduza o número de dias úteis do mês para calcular o Vale Transporte.");
            return;
        }
    } else {
        if (!valor) {
            alert("Por favor, introduza o valor do benefício.");
            return;
        }
    }

    // Regra da Ajuda de Custo
    if (tipo === 'Ajuda de Custo / Outros') {
        const descInput = document.getElementById('lote-descricao');
        if (descInput && descInput.value) {
            tipo = `Ajuda de Custo / Outros - ${descInput.value}`;
        } else {
            alert("Por favor, especifique o motivo da Ajuda de Custo / Outros.");
            return;
        }
    }

    const caixinhasMarcadas = document.querySelectorAll('.chk-lote:checked');
    const idsEscolhidos = Array.from(caixinhasMarcadas).map(chk => chk.value);

    if (idsEscolhidos.length === 0) {
        alert("Tem de selecionar pelo menos um funcionário na lista.");
        return;
    }

    // Mensagem de confirmação que muda consoante é VT ou valor fixo!
    const textoConfirmacao = (tipo === 'Vale Transporte') 
        ? `Vai calcular o Vale Transporte (${dias} dias) multiplicando pelo valor individual da tarifa de ${idsEscolhidos.length} funcionários.\nDeseja continuar?` 
        : `Vai lançar ${tipo} no valor de R$ ${valor} para ${idsEscolhidos.length} funcionários.\nDeseja continuar?`;

    if (!confirm(textoConfirmacao)) {
        return;
    }

    try {
        const response = await fetchAPI('/api/beneficios/lote', {
            method: 'POST',
            body: JSON.stringify({
                funcionarios_ids: idsEscolhidos,
                tipo_beneficio: tipo,
                valor_total: valor || 0,
                dias_uteis: dias || 0,     // Enviamos os dias úteis para o Motor fazer as contas
                mes_referencia: mes,
                registrado_por: sessionStorage.getItem('userName') || 'Sistema'
            })
        });

        const data = await response.json();
        
        if (response && response.ok) {
            alert(data.mensagem);
            document.getElementById('modal-lote').style.display = 'none';
            document.getElementById('mesBeneficioFiltro').value = mes; 
            await window.carregarTelaBeneficios(); 
        } else {
            alert(data.erro || "Erro ao lançar em lote.");
        }
    } catch (error) {
        alert("Erro de comunicação com o servidor.");
    }
};

// 6. ABRIR E FECHAR MENU DE SETORES
window.toggleDropdownSetores = function() {
    const container = document.getElementById('lote-container-setores');
    if (container.style.display === 'none' || container.style.display === '') {
        container.style.display = 'flex'; 
    } else {
        container.style.display = 'none'; 
    }
};
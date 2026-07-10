import { fetchAPI } from '../api.js';

// --- LÓGICA DO CONTROLO DE ALMOÇOS ---

async function carregarTelaAlmocos() {
    let dataEl = document.getElementById('dataAlmocoFiltro');
    
    // Se a data estiver vazia (primeiro acesso), define para o dia de HOJE
    if (!dataEl.value) {
        const hoje = new Date().toISOString().split('T')[0];
        dataEl.value = hoje;
    }
    const dataEscolhida = dataEl.value;

    try {
        // 1. Vai buscar TODOS os funcionários
        const resFunc = await fetchAPI('/api/funcionarios');
        const funcionarios = await resFunc.json();

        // 2. Vai buscar os ALMOÇOS já registados neste dia específico
        const resAlmocos = await fetchAPI(`/api/almocos?data=${dataEscolhida}`);
        const almocos = await resAlmocos.json();

        const tbody = document.getElementById('tabela-almocos-body');
        tbody.innerHTML = '';

       // Filtra funcionários ativos E que comem na empresa
    const ativos = funcionarios.filter(f => f.status === 'Ativo' && f.come_na_empresa === 1);

        ativos.forEach(func => {
            // Verifica se o funcionário atual já tem registo na lista de almoços do dia
            const registro = almocos.find(a => a.funcionario_id === func.id);

            let statusHtml = '';
            let acaoHtml = '';

            if (registro) {
                // Existe registro. Vamos ver se ele almoçou ou faltou
                if (registro.consumiu === 1) {
                    statusHtml = `<span class="badge bg-success" style="background: #10b981; color: white;"><i class="ph-bold ph-check"></i> Presente</span>`;
                } else {
                    // A pessoa faltou/atestado, então mostramos o motivo em vermelho
                    statusHtml = `<span class="badge" style="background: #ef4444; color: white;"><i class="ph-bold ph-warning"></i> ${registro.observacao}</span>`;
                }
                
                acaoHtml = `<button onclick="desmarcarAlmoco(${registro.id})" class="btn-outline" style="color: #ef4444; border-color: #ef4444;" title="Remover Registo"><i class="ph-bold ph-x"></i> Desfazer</button>`;
            } else {
                // Se ainda não importamos a planilha nem marcamos nada manualmente, fica pendente
                statusHtml = `<span class="badge badge-neutral">Pendente</span>`;
                acaoHtml = `<button onclick="marcarAlmoco(${func.id})" class="btn-primary" style="background: #10b981; border-color: #10b981;"><i class="ph-bold ph-fork-knife"></i> Marcar Almoço</button>`;
            }

            tbody.innerHTML += `
                <tr>
                    <td style="font-weight: 500;">${func.nome}</td>
                    <td>${func.setor}</td>
                    <td>${statusHtml}</td>
                    <td style="text-align: right;">${acaoHtml}</td>
                </tr>
            `;
        });

        // --- INÍCIO DA LÓGICA DE RESUMO PARA O FORNECEDOR ---
       // --- INÍCIO DA LÓGICA DE RESUMO PARA O FORNECEDOR ---
        let totalPresentes = 0;
        let contMatriz = 0;
        let contFilial = 0;
        let contFitness = 0;
        let contPorco = 0;
        let contPeixe = 0;
        let contPadrao = 0;

        ativos.forEach(func => {
            const registro = almocos.find(a => a.funcionario_id === func.id);
            // Só contamos na comida se ele tem registro E consumiu = 1 (Presente)
            if (registro && registro.consumiu === 1) {
                totalPresentes++;
                
                // Separa entre Matriz e Filial
                if (func.refeitorio === 'Filial') {
                    contFilial++;
                } else {
                    contMatriz++;
                }
                
                let temRestricao = false;

                if (func.dieta_fitness === 1) {
                    contFitness++;
                    temRestricao = true;
                }
                if (func.restricao_porco === 1 && func.dieta_fitness === 0) {
                    contPorco++;
                    temRestricao = true;
                }
                if (func.restricao_peixe === 1 && func.dieta_fitness === 0) {
                    contPeixe++;
                    temRestricao = true;
                }

                if (!temRestricao) {
                    contPadrao++;
                }
            }
        });

        // Mostra o painel e atualiza os números se tiver alguém presente
        const painelResumo = document.getElementById('painel-resumo-almocos');
        if (totalPresentes > 0) {
            painelResumo.style.display = 'block';
            document.getElementById('resumo-total').innerText = totalPresentes;
            document.getElementById('resumo-matriz').innerText = contMatriz;
            document.getElementById('resumo-filial').innerText = contFilial;
            document.getElementById('resumo-fitness').innerText = contFitness;
            document.getElementById('resumo-porco').innerText = contPorco;
            document.getElementById('resumo-peixe').innerText = contPeixe;
            document.getElementById('resumo-padrao').innerText = contPadrao;
        } else {
            painelResumo.style.display = 'none';
        }
        // --- FIM DA LÓGICA DE RESUMO ---

    } catch (error) {
        console.error("Erro ao carregar almoços:", error);
    }
}

async function marcarAlmoco(funcionario_id) {
    const data = document.getElementById('dataAlmocoFiltro').value;
    const userName = sessionStorage.getItem('userName') || 'Sistema'; 

    try {
        const response = await fetchAPI('/api/almocos', {
            method: 'POST',
            body: JSON.stringify({
                funcionario_id: funcionario_id,
                data: data,
                observacao: '',
                registrado_por: userName
            })
        });

        if (response && response.ok) {
            carregarTelaAlmocos(); // Recarrega a tabela na hora
        } else {
            const err = await response.json();
            alert(err.erro || "Erro ao registar almoço.");
        }
    } catch (error) {
        alert("Erro de comunicação com o servidor.");
    }
}

async function desmarcarAlmoco(id) {
    if(confirm("Tem a certeza que deseja remover este almoço da lista de hoje?")) {
        try {
            await fetchAPI(`/api/almocos/${id}`, { 
                method: 'DELETE'
            });
            carregarTelaAlmocos(); // Atualiza a tela
        } catch (error) {
            alert("Erro ao remover registo.");
        }
    }
}

// Expõe as funções para o HTML
window.carregarTelaAlmocos = carregarTelaAlmocos;
window.marcarAlmoco = marcarAlmoco;
window.desmarcarAlmoco = desmarcarAlmoco;

// --- FUNÇÃO PARA LER O ARQUIVO DE PONTO (EM LOTE) ---
function processarPlanilhaPonto(event) {
    const file = event.target.files[0];
    if (!file) return;

    const btn = document.getElementById('btnImportarPonto');
    btn.innerHTML = `<i class="ph-bold ph-spinner ph-spin"></i> A ler arquivo...`;
    btn.disabled = true;

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { range: 1 });

            if (jsonData.length === 0) {
                alert("A planilha parece estar vazia ou fora do formato esperado.");
                return;
            }

            // Função mágica para converter o número do Excel (Ex: 46162) numa data real (YYYY-MM-DD)
            const converterDataExcel = (serial) => {
                if (!serial || isNaN(serial)) return null;
                const utc_days  = Math.floor(serial - 25569);
                const utc_value = utc_days * 86400;                                        
                const dataObj = new Date(utc_value * 1000);
                dataObj.setMinutes(dataObj.getMinutes() + dataObj.getTimezoneOffset());
                const ano = dataObj.getFullYear();
                const mes = String(dataObj.getMonth() + 1).padStart(2, '0');
                const dia = String(dataObj.getDate()).padStart(2, '0');
                return `${ano}-${mes}-${dia}`;
            };

            // Mapeia os dados extraindo a Data, Nome, Setor e Afastamento linha a linha
            const registrosLidos = jsonData
                .filter(row => row.Nome && row.Nome.trim() !== '')
                .map(row => ({
                    data: converterDataExcel(row.Data), // Lê a data da própria linha!
                    nome: row.Nome,
                    setor: row.Setor || 'NÃO INFORMADO',
                    afastamento: row.Afastamento || ''
                }))
                .filter(row => row.data !== null); // Ignora linhas que não tenham uma data válida

            const payload = {
                registros: registrosLidos,
                registrado_por: sessionStorage.getItem('userName') || 'Sistema'
            };

            const response = await fetchAPI('/api/almocos/importar', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            const result = await response.json();
            
            if (response && response.ok) {
                alert(result.resumo);
                carregarTelaAlmocos(); 
                if(window.carregarDadosDashboard) window.carregarDadosDashboard(); 
            } else {
                alert("Erro: " + result.erro);
            }

        } catch (error) {
            console.error(error);
            alert("Erro ao ler a planilha. Verifique se o formato está correto.");
        } finally {
            btn.innerHTML = `<i class="ph-bold ph-upload-simple"></i> Importar Ponto do Dia`;
            btn.disabled = false;
            document.getElementById('arquivoPontoCSV').value = ""; 
        }
    };

    reader.readAsArrayBuffer(file);
}

// Expõe a função para o HTML poder clicar nela
window.processarPlanilhaPonto = processarPlanilhaPonto;

// --- FUNÇÃO DE PESQUISA (FILTRO DIÁRIO) ---
function filtrarAlmocos() {
    const input = document.getElementById('searchAlmocos').value.toLowerCase();
    const linhas = document.querySelectorAll('#tabela-almocos-body tr');

    linhas.forEach(linha => {
        const nome = linha.cells[0].innerText.toLowerCase();
        const setor = linha.cells[1].innerText.toLowerCase();

        if (nome.includes(input) || setor.includes(input)) {
            linha.style.display = '';
        } else {
            linha.style.display = 'none';
        }
    });
}

// Expõe a função para o HTML
window.filtrarAlmocos = filtrarAlmocos;
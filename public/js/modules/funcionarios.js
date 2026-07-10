import { fetchAPI } from '../api.js';

// --- FUNÇÕES DE INTERFACE ---
function toggleOpcoesDieta() {
    const comeEmpresa = document.getElementById('func-come-empresa').value;
    const divOpcoes = document.getElementById('div-opcoes-dieta');
    if (divOpcoes) {
        divOpcoes.style.display = comeEmpresa === '1' ? 'flex' : 'none';
    }
}
window.toggleOpcoesDieta = toggleOpcoesDieta; 

function abrirModalFuncionario(id = null) {
    document.getElementById('form-funcionario').reset();
    document.getElementById('func-id').value = '';
    document.getElementById('titulo-modal-funcionario').innerText = id ? 'Editar Funcionário' : 'Novo Funcionário';
    
    document.getElementById('func-come-empresa').value = '1';
    document.getElementById('func-restricao-porco').checked = false;
    document.getElementById('func-restricao-peixe').checked = false;
    document.getElementById('func-dieta-fitness').checked = false;
    
    toggleOpcoesDieta();
    
    // INTELIGÊNCIA DO BOTÃO DE EXCLUIR
    const areaExcluir = document.getElementById('area-excluir-funcionario');
    if (id) {
        carregarDadosFuncionario(id);
        // Se for edição, criamos o botão vermelho no lado esquerdo!
        if(areaExcluir) {
            areaExcluir.innerHTML = `
                <button type="button" class="btn-outline" onclick="excluirFuncionario(${id})" style="color: #ef4444; border-color: #fca5a5; background: #fef2f2; padding: 8px 15px;">
                    <i class="ph-bold ph-trash"></i> Excluir Cadastro
                </button>
            `;
        }
    } else {
        // Se for um Novo Funcionário, o canto esquerdo fica vazio
        if(areaExcluir) areaExcluir.innerHTML = ''; 
    }
    
    document.getElementById('modal-funcionario').style.display = 'flex';
}

function fecharModalFuncionario() {
    document.getElementById('modal-funcionario').style.display = 'none';
}

// --- INTEGRAÇÃO COM A API ---

async function listarFuncionarios() {
    try {
        const response = await fetchAPI('/api/funcionarios');
        const funcionarios = await response.json();
        
        const tbody = document.getElementById('tabela-funcionarios-body');
        if (!tbody) return;
        tbody.innerHTML = '';
        
        funcionarios.forEach(f => {
            tbody.innerHTML += `
                <tr>
                    <td>${f.nome}</td>
                    <td>${f.setor}</td>
                    <td><span class="badge ${f.status === 'Ativo' ? 'bg-success' : 'bg-danger'}">${f.status}</span></td>
                   <td style="text-align: right;">
                        <button onclick="abrirModalFuncionario(${f.id})" class="btn-outline" style="padding: 6px 12px; display: inline-flex; align-items: center; justify-content: center;" title="Editar Perfil">
                            <i class="ph-bold ph-pencil-simple"></i> Abrir / Editar
                        </button>
                    </td>
                </tr>
            `;
        });
    } catch (error) {
        console.error("Erro ao listar funcionários:", error);
    }
}

async function salvarFuncionario(event) {
    event.preventDefault();
    
    const id = document.getElementById('func-id').value;
    
    // Agora recolhemos também o CPF, Cargo, VT e Valor do VT
    const dados = {
        nome: document.getElementById('func-nome').value,
        cpf: document.getElementById('func-cpf') ? document.getElementById('func-cpf').value : '',
        cargo: document.getElementById('func-cargo') ? document.getElementById('func-cargo').value : '',
        setor: document.getElementById('func-setor').value,
        refeitorio: document.getElementById('func-refeitorio') ? document.getElementById('func-refeitorio').value : 'Matriz',
        usa_vt: document.getElementById('func-usa-vt') && document.getElementById('func-usa-vt').checked ? 1 : 0,
        valor_vt_diario: document.getElementById('func-valor-vt') ? parseFloat(document.getElementById('func-valor-vt').value || 0) : 0,
        come_na_empresa: parseInt(document.getElementById('func-come-empresa').value),
        restricao_porco: document.getElementById('func-restricao-porco').checked ? 1 : 0,
        restricao_peixe: document.getElementById('func-restricao-peixe').checked ? 1 : 0,
        dieta_fitness: document.getElementById('func-dieta-fitness').checked ? 1 : 0
    };
    
    const metodo = id ? 'PUT' : 'POST';
    const url = id ? `/api/funcionarios/${id}` : '/api/funcionarios';
    
    try {
        await fetchAPI(url, {
            method: metodo,
            body: JSON.stringify(dados)
        });
        
        document.getElementById('modal-funcionario').style.display = 'none';
        listarFuncionarios(); 
        alert("Funcionário salvo com sucesso!");
    } catch (error) {
        alert("Erro ao salvar funcionário.");
    }
}

async function carregarDadosFuncionario(id) {
    const response = await fetchAPI(`/api/funcionarios/${id}`);
    const f = await response.json();
    
    document.getElementById('func-id').value = f.id;
    document.getElementById('func-nome').value = f.nome;
    document.getElementById('func-setor').value = f.setor;
    
    // Preenche os novos campos se eles existirem no HTML
    if (document.getElementById('func-cpf')) document.getElementById('func-cpf').value = f.cpf || '';
    if (document.getElementById('func-cargo')) document.getElementById('func-cargo').value = f.cargo || '';
    if (document.getElementById('func-usa-vt')) document.getElementById('func-usa-vt').checked = f.usa_vt === 1;
    if (document.getElementById('func-valor-vt')) document.getElementById('func-valor-vt').value = f.valor_vt_diario || '';
    if (document.getElementById('func-refeitorio')) document.getElementById('func-refeitorio').value = f.refeitorio || 'Matriz';

    document.getElementById('func-come-empresa').value = f.come_na_empresa !== undefined ? f.come_na_empresa : 1;
    document.getElementById('func-restricao-porco').checked = f.restricao_porco === 1;
    document.getElementById('func-restricao-peixe').checked = f.restricao_peixe === 1;
    document.getElementById('func-dieta-fitness').checked = f.dieta_fitness === 1;
    
    toggleOpcoesDieta();
}

async function excluirFuncionario(id) {
    if(confirm("ATENÇÃO: Tem certeza que deseja excluir permanentemente este funcionário?")) {
        await fetchAPI(`/api/funcionarios/${id}`, {
            method: 'DELETE'
        });
        fecharModalFuncionario(); // Fecha a janela de edição!
        listarFuncionarios();     // Atualiza a tabela no fundo
    }
}

document.addEventListener('DOMContentLoaded', listarFuncionarios);

window.abrirModalFuncionario = abrirModalFuncionario;
window.fecharModalFuncionario = fecharModalFuncionario;
window.salvarFuncionario = salvarFuncionario;
window.excluirFuncionario = excluirFuncionario;
window.listarFuncionarios = listarFuncionarios;

function filtrarFuncionarios() {
    const input = document.getElementById('searchFuncionarios').value.toLowerCase();
    const linhas = document.querySelectorAll('#tabela-funcionarios-body tr');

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
window.filtrarFuncionarios = filtrarFuncionarios;
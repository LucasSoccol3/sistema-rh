import { fetchAPI } from '../api.js';

async function carregarParametrosRH() {
    try {
        const response = await fetchAPI('/api/sistema/config');
        const configs = await response.json();
        
        if (configs) {
            if (configs.preco_almoco_empresa) document.getElementById('cfg-preco-empresa').value = parseFloat(configs.preco_almoco_empresa).toFixed(2);
            if (configs.preco_almoco_funcionario) document.getElementById('cfg-preco-funcionario').value = parseFloat(configs.preco_almoco_funcionario).toFixed(2);
        }
    } catch (error) { console.error("Erro ao carregar parâmetros do RH:", error); }
}

async function salvarParametrosRH() {
    const precoEmpresa = document.getElementById('cfg-preco-empresa').value;
    const precoFuncionario = document.getElementById('cfg-preco-funcionario').value;
    
    if (!precoEmpresa || !precoFuncionario) {
        alert("Por favor, preencha os dois valores.");
        return;
    }

    try {
        const response = await fetchAPI('/api/sistema/config', {
            method: 'POST',
            body: JSON.stringify({ 
                preco_almoco_empresa: precoEmpresa, 
                preco_almoco_funcionario: precoFuncionario 
            })
        });

        if (response && response.ok) {
            alert("Parâmetros do RH atualizados com sucesso!");
        } else {
            alert("Erro ao salvar as definições.");
        }
    } catch (error) { alert("Erro de ligação ao servidor."); }
}

window.carregarParametrosRH = carregarParametrosRH;
window.salvarParametrosRH = salvarParametrosRH;
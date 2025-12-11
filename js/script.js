 // Variáveis de ambiente e configuração da API
const apiKey = "AIzaSyCEcNQNUkPI4Wjq14rGXQT8RKv0y_hzj8Y";
// O modelo usado é o gemini-2.5-flash com grounding de busca habilitado por padrão
const apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent";

// Referências aos elementos do DOM
const promptInput = document.getElementById('promptInput');
const generateButton = document.getElementById('generateButton');
const buttonText = document.getElementById('buttonText');
const loadingIndicator = document.getElementById('loadingIndicator');
const responseText = document.getElementById('responseText');
const sourcesContainer = document.getElementById('sourcesContainer');
const sourcesList = document.getElementById('sourcesList');
const errorMessage = document.getElementById('errorMessage');

/**
 * Função utilitária para conversão de base64 (mantida para robustez do ambiente).
 */
function base64ToArrayBuffer(base64) {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
}

/**
 * Gerencia o estado de carregamento e interface.
 * @param {boolean} isLoading - Indica se a requisição está em andamento.
 */
function setLoading(isLoading) {
    generateButton.disabled = isLoading;
    if (isLoading) {
        buttonText.textContent = 'Gerando...';
        //loadingIndicator.classList.remove('hidden');
        errorMessage.classList.add('hidden');
    } else {
        buttonText.textContent = 'Gerar Conteúdo';
        //loadingIndicator.classList.add('hidden');
    }
}

/**
 * Chama a API do Gemini com backoff exponencial para lidar com falhas temporárias.
 * @param {object} payload - O corpo da requisição JSON.
 * @param {number} attempt - Tentativa atual.
 * @param {number} maxAttempts - Máximo de tentativas.
 */
async function fetchWithBackoff(payload, attempt = 1, maxAttempts = 5) {
    if (attempt > maxAttempts) {
        throw new Error("Falha ao se comunicar com a API após várias tentativas.");
    }

    const url = apiKey ? `${apiUrl}?key=${apiKey}` : apiUrl;
    
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            return await response.json();
        }

        // Lidar com erros de limite de taxa (429) ou servidor (5xx)
        if (response.status === 429 || response.status >= 500) {
            const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
            console.warn(`Tentativa ${attempt} falhou com status ${response.status}. Retentando em ${delay / 1000}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            return fetchWithBackoff(payload, attempt + 1, maxAttempts);
        }

        const errorBody = await response.text();
        throw new Error(`Erro da API (${response.status}): ${errorBody}`);

    } catch (error) {
        // Lidar com erros de rede
        const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        console.error(`Tentativa ${attempt} falhou:`, error.message);
        await new Promise(resolve => setTimeout(resolve, delay));
        return fetchWithBackoff(payload, attempt + 1, maxAttempts);
    }
}

/**
 * Executa a lógica principal de geração de conteúdo.
 */
async function generateContent() {
    const userQuery = promptInput.value.trim();
    if (!userQuery) {
        responseText.textContent = "Por favor, insira um texto (prompt) para a IA gerar o conteúdo.";
        sourcesContainer.classList.add('hidden');
        return;
    }

    setLoading(true);
    responseText.textContent = "Aguarde, a IA está pensando e pesquisando...";
    //sourcesContainer.classList.add('hidden');
    errorMessage.classList.add('hidden');

    const systemPrompt = "Aja como um escritor de conteúdo especializado, fornecendo uma resposta detalhada, bem estruturada e fácil de ler, baseada nos fatos encontrados. Mantenha o tom profissional e informativo.";

    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        
        // Ativa a Pesquisa Google para grounding
        tools: [{ "google_search": {} }],
        
        systemInstruction: {
            parts: [{ text: systemPrompt }]
        },
    };

    try {
        const result = await fetchWithBackoff(payload);
        
        const candidate = result.candidates?.[0];

        if (candidate && candidate.content?.parts?.[0]?.text) {
            // 1. Extrai o texto gerado
            const text = candidate.content.parts[0].text;
            responseText.textContent = text;

            // 2. Extrai as fontes (citações)
            let sources = [];
            const groundingMetadata = candidate.groundingMetadata;
            
            if (groundingMetadata && groundingMetadata.groundingAttributions) {
                sources = groundingMetadata.groundingAttributions
                    .map(attribution => ({
                        uri: attribution.web?.uri,
                        title: attribution.web?.title,
                    }))
                    .filter(source => source.uri && source.title);
            }

            // // 3. Exibe as fontes
            // sourcesList.innerHTML = ''; 
            // if (sources.length > 0) {
            //     sources.forEach((source, index) => {
            //         const li = document.createElement('li');
            //         li.innerHTML = `
            //             <a href="${source.uri}" target="_blank" rel="noopener noreferrer" 
            //                 class="source-link">
            //                 ${index + 1}. ${source.title}
            //             </a>
            //         `;
            //         sourcesList.appendChild(li);
            //     });
            //     sourcesContainer.classList.remove('hidden');
            // } else {
            //     sourcesContainer.classList.add('hidden');
            // }

        } else {
            responseText.textContent = "Não foi possível gerar uma resposta. A resposta da API estava vazia ou incompleta.";
            errorMessage.classList.remove('hidden');
        }

    } catch (error) {
        console.error("Erro na chamada principal:", error);
        responseText.textContent = "Desculpe, houve um erro ao processar sua solicitação.";
        errorMessage.classList.remove('hidden');
    } finally {
        setLoading(false);
    }
}
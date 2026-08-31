// STATE MANAGEMENT SYSTEM
const STATE = {
    IDLE: 'IDLE',
    LISTENING: 'LISTENING',
    PROCESSING: 'PROCESSING',
    SPEAKING: 'SPEAKING'
};

let currentState = STATE.IDLE;
let currentLevel = "Normal";
let currentTopic = "TopicA";
let chatHistory = [];
let recognition = null;
let ttsTimeout = null;

// GLOBAL VARIABLE UNTUK MENCEGAH BUG CHROME GARBAGE COLLECTION
let globalUtterance = null;
let audioUnlocked = false;

document.addEventListener('DOMContentLoaded', () => {
    setupSpeechRecognition();
});

function nav(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// 1. UNLOCK AUDIO PADA KLIK PERTAMA
function unlockAudio() {
    if (!audioUnlocked && 'speechSynthesis' in window) {
        const dummy = new SpeechSynthesisUtterance('');
        window.speechSynthesis.speak(dummy);
        audioUnlocked = true;
    }
}

function selectLevel(level) {
    unlockAudio(); // Buka kunci audio saat user memilih level
    currentLevel = level;
    document.getElementById('selected-level-title').innerText = `Level: ${level}`;
    nav('topic-menu');
}

function startSession(topic) {
    unlockAudio();
    currentTopic = topic;
    chatHistory = []; 
    
    document.getElementById('level-display').innerText = `${currentLevel} | ${topic === 'TopicA' ? 'Topik A' : 'Topik B'}`;
    document.getElementById('chat-box').innerHTML = "";
    
    nav('game-screen');
    setGameState(STATE.IDLE);

    processConversation(""); 
}

function setGameState(newState) {
    currentState = newState;
    const statusText = document.getElementById('status-text');
    const micBtn = document.getElementById('mic-btn');

    switch (newState) {
        case STATE.IDLE:
            statusText.innerText = "Klik Mic untuk menjawab (Bahasa Jepang)";
            statusText.style.color = "#00f3ff";
            micBtn.classList.remove('recording', 'disabled');
            micBtn.disabled = false;
            break;
            
        case STATE.LISTENING:
            statusText.innerText = "🎤 Mendengarkan... (Silakan Bicara)";
            statusText.style.color = "#ff007f";
            micBtn.classList.add('recording');
            micBtn.disabled = false;
            break;

        case STATE.PROCESSING:
            statusText.innerText = "🤖 AI sedang memikirkan respon...";
            statusText.style.color = "#ffcc00";
            micBtn.classList.remove('recording');
            micBtn.classList.add('disabled');
            micBtn.disabled = true;
            break;

        case STATE.SPEAKING:
            statusText.innerText = "🔊 AI sedang berbicara...";
            statusText.style.color = "#00ff66";
            micBtn.classList.remove('recording');
            micBtn.disabled = false; 
            break;
    }
}

// 2. SETUP MIC DENGAN ERROR HANDLING YANG LEBIH BAIK
function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        document.getElementById('status-text').innerText = "Browser tidak mendukung Mic. Gunakan Chrome.";
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
        setGameState(STATE.LISTENING);
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (transcript.trim() !== "") {
            addChat("You", transcript);
            processConversation(transcript);
        } else {
            setGameState(STATE.IDLE);
        }
    };

    recognition.onerror = (event) => {
        console.warn("STT Error:", event.error);
        if (event.error === 'not-allowed') {
            alert("Akses mikrofon ditolak. Izinkan mikrofon di pengaturan browser Anda.");
        }
        setGameState(STATE.IDLE);
    };

    recognition.onend = () => {
        if (currentState === STATE.LISTENING) {
            setGameState(STATE.IDLE);
        }
    };
}

function toggleMic() {
    if (!recognition) return;

    if (currentState === STATE.SPEAKING) {
        window.speechSynthesis.cancel(); // Matikan suara AI
        clearTimeout(ttsTimeout);
        setGameState(STATE.IDLE);
        
        // Beri jeda 300ms agar browser benar-benar mematikan speaker sebelum menyalakan mic
        setTimeout(() => {
            try { recognition.start(); } catch(e) { console.log(e); }
        }, 300);
        return;
    }

    if (currentState === STATE.IDLE) {
        try {
            recognition.start();
        } catch (e) {
            recognition.stop();
            setTimeout(() => recognition.start(), 300);
        }
    } else if (currentState === STATE.LISTENING) {
        recognition.stop();
        setGameState(STATE.IDLE);
    }
}

// 3. FIX BUG AUDIO CHROME (GLOBAL UTTERANCE)
function speakJapanese(text) {
    if (!('speechSynthesis' in window)) {
        setGameState(STATE.IDLE);
        return;
    }

    window.speechSynthesis.cancel(); 
    clearTimeout(ttsTimeout);

    // Gunakan variabel global agar tidak dihapus oleh browser
    globalUtterance = new SpeechSynthesisUtterance(text);
    globalUtterance.lang = 'ja-JP';
    globalUtterance.rate = 0.9; 

    const gender = document.getElementById('audio-gender').value;
    globalUtterance.pitch = (gender === "female") ? 1.1 : 0.85;

    let hasEnded = false;

    const finishSpeech = () => {
        if (!hasEnded) {
            hasEnded = true;
            clearTimeout(ttsTimeout);
            setGameState(STATE.IDLE);
        }
    };

    globalUtterance.onend = finishSpeech;
    
    globalUtterance.onerror = (e) => {
        console.warn("TTS Error:", e);
        finishSpeech();
    };

    setGameState(STATE.SPEAKING);
    window.speechSynthesis.speak(globalUtterance);

    // Fallback: Jika event onend gagal dipanggil browser, reset otomatis berdasarkan panjang teks
    const estimatedTime = (text.length * 200) + 2000; 
    ttsTimeout = setTimeout(() => {
        if (currentState === STATE.SPEAKING) {
            console.warn("Fallback TTS Timeout: Mereset state ke IDLE.");
            finishSpeech();
        }
    }, estimatedTime);
}

async function processConversation(userText) {
    setGameState(STATE.PROCESSING);

    if (userText) {
        chatHistory.push({ sender: 'You', text: userText });
    }

    try {
        const response = await fetch('/api/gemini', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userText: userText,
                currentLevel: currentLevel,
                currentTopic: currentTopic,
                history: chatHistory.slice(-6) 
            })
        });

        if (!response.ok) throw new Error("Gagal mengambil respon");

        const data = await response.json();

        const aiReplyJa = data.aiReplyJa || "すみません、わかりませんでした。";
        const aiReplyId = data.aiReplyId || "";
        const options = data.options || [];

        chatHistory.push({ sender: 'AI', text: aiReplyJa });

        addChat("AI", aiReplyJa, aiReplyId);
        updateDialogueOptions(options);

        // Putar audio AI setelah UI terupdate
        setTimeout(() => {
            speakJapanese(aiReplyJa);
        }, 100);

    } catch (error) {
        console.error("Fetch Error:", error);
        addChat("AI", "通信エラーが発生しました。(Terjadi kesalahan koneksi.)");
        setGameState(STATE.IDLE);
    }
}

function addChat(sender, textJa, textId = "") {
    const chatBox = document.getElementById('chat-box');
    const msgDiv = document.createElement('div');
    msgDiv.className = `chat-msg ${sender === 'AI' ? 'chat-ai' : 'chat-user'}`;

    let htmlContent = `<strong>${sender}:</strong> ${textJa}`;
    if (textId) {
        htmlContent += `<div class="translation-text">${textId}</div>`;
    }

    msgDiv.innerHTML = htmlContent;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function updateDialogueOptions(optionsArray) {
    const container = document.getElementById('dialogue-options');
    container.innerHTML = "";

    optionsArray.forEach(optionText => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.innerText = optionText;
        btn.onclick = () => {
            if (currentState === STATE.PROCESSING) return;
            // Jika user memilih tombol, matikan suara AI jika masih berbicara
            if (currentState === STATE.SPEAKING) {
                window.speechSynthesis.cancel();
            }
            addChat("You", optionText);
            processConversation(optionText);
        };
        container.appendChild(btn);
    });
}

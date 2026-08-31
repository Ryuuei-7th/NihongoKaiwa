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

// INISIALISASI SAAT HALAMAN DIMUAT
document.addEventListener('DOMContentLoaded', () => {
    setupSpeechRecognition();
});

function nav(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// ALUR PEMILIHAN TOPIK
function selectLevel(level) {
    currentLevel = level;
    document.getElementById('selected-level-title').innerText = `Level: ${level}`;
    nav('topic-menu');
}

function startSession(topic) {
    currentTopic = topic;
    chatHistory = []; // Reset riwayat percakapan baru
    
    document.getElementById('level-display').innerText = `${currentLevel} | ${topic === 'TopicA' ? 'Topik A (Hobi/Harian)' : 'Topik B (Situasi Praktis)'}`;
    document.getElementById('chat-box').innerHTML = "";
    
    nav('game-screen');
    setGameState(STATE.IDLE);

    // AI Memulai Percakapan Pertama Kali
    processConversation("");
}

// MANAJEMEN STATUS GAME & UI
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
            micBtn.disabled = false; // Memungkinkan penghentian suara jika diklik
            break;
    }
}

// SETUP SPEECH RECOGNITION (MIC)
function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        document.getElementById('status-text').innerText = "Browser tidak mendukung Mic. Gunakan Google Chrome.";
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
        addChat("You", transcript);
        processConversation(transcript);
    };

    recognition.onerror = (event) => {
        console.warn("STT Warning/Error:", event.error);
        if (event.error !== 'no-speech') {
            alert("Terjadi kendala pada mikrofon: " + event.error);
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

    // Jika AI sedang berbicara, hentikan suara AI lalu mulai mendengarkan
    if (currentState === STATE.SPEAKING) {
        window.speechSynthesis.cancel();
        clearTimeout(ttsTimeout);
        recognition.start();
        return;
    }

    if (currentState === STATE.IDLE) {
        try {
            recognition.start();
        } catch (e) {
            recognition.stop();
            setTimeout(() => recognition.start(), 200);
        }
    } else if (currentState === STATE.LISTENING) {
        recognition.stop();
        setGameState(STATE.IDLE);
    }
}

// SETUP TEXT-TO-SPEECH (SPEAKER)
function speakJapanese(text, callback) {
    if (!('speechSynthesis' in window)) {
        if (callback) callback();
        return;
    }

    window.speechSynthesis.cancel(); // Bersihkan antrean suara lama
    clearTimeout(ttsTimeout);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.9; // Kecepatan ideal untuk belajar

    const gender = document.getElementById('audio-gender').value;
    utterance.pitch = (gender === "female") ? 1.1 : 0.85;

    let hasEnded = false;

    const finishSpeech = () => {
        if (!hasEnded) {
            hasEnded = true;
            clearTimeout(ttsTimeout);
            setGameState(STATE.IDLE);
            if (callback) callback();
        }
    };

    utterance.onend = finishSpeech;
    utterance.onerror = (e) => {
        console.warn("TTS Error:", e);
        finishSpeech();
    };

    setGameState(STATE.SPEAKING);
    window.speechSynthesis.speak(utterance);

    // Safety Timeout: Jika browser gagal memicu event 'onend', paksa reset state setelah 12 detik
    ttsTimeout = setTimeout(() => {
        console.warn("TTS Safety timeout triggered.");
        finishSpeech();
    }, 12000);
}

// KOMUNIKASI DENGAN BACKEND (GEMINI API)
async function processConversation(userText) {
    setGameState(STATE.PROCESSING);

    // Simpan pesan user ke history lokal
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
                history: chatHistory.slice(-6) // Kirim 6 riwayat percakapan terakhir
            })
        });

        const data = await response.json();

        const aiReplyJa = data.aiReplyJa || "すみません、わかりませんでした。";
        const aiReplyId = data.aiReplyId || "";
        const options = data.options || [];

        // Simpan balasan AI ke history
        chatHistory.push({ sender: 'AI', text: aiReplyJa });

        // Tampilkan ke UI Chat
        addChat("AI", aiReplyJa, aiReplyId);
        updateDialogueOptions(options);

        // Putar Audio AI
        speakJapanese(aiReplyJa);

    } catch (error) {
        console.error("Fetch Error:", error);
        addChat("AI", "通信エラーが発生しました。(Terjadi kesalahan koneksi.)");
        setGameState(STATE.IDLE);
    }
}

// FUNGSI PENDUKUNG UI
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
            addChat("You", optionText);
            processConversation(optionText);
        };
        container.appendChild(btn);
    });
}

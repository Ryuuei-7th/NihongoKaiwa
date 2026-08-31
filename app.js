let currentLevel = "";
let isRecording = false;
let recognition;
let audioUnlocked = false;

// --- NAVIGASI UI ---
function nav(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// --- INISIASI GAME ---
function startGame(level) {
    currentLevel = level;
    document.getElementById('level-display').innerText = `Tingkat: ${level}`;
    document.getElementById('chat-box').innerHTML = "";
    nav('game-screen');
    
    // Unlock Audio Browser (Mencegah blokir Autoplay)
    if (!audioUnlocked && 'speechSynthesis' in window) {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
        audioUnlocked = true;
    }

    setupSpeechRecognition();
    
    setTimeout(() => {
        const salam = "こんにちは、会話の練習を始めましょう！";
        addChat("AI", salam);
        speakJapanese(salam);
    }, 500);
}

function addChat(sender, text) {
    const chatBox = document.getElementById('chat-box');
    const className = sender === "AI" ? "chat-ai" : "chat-user";
    chatBox.innerHTML += `<div class="chat-msg ${className}"><strong>${sender}:</strong> ${text}</div>`;
    chatBox.scrollTop = chatBox.scrollHeight;
}

// --- MICROPHONE (Speech-to-Text) ---
function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        document.getElementById('status-text').innerText = "Browser tidak mendukung Mic. Gunakan Chrome.";
        return;
    }
    
    recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP'; 
    recognition.interimResults = false;

    recognition.onstart = () => {
        isRecording = true;
        document.getElementById('mic-btn').classList.add('recording');
        document.getElementById('status-text').innerText = "Mendengarkan... (Bicara dalam bahasa Jepang)";
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        addChat("You", transcript);
        fetchAiResponse(transcript); // Panggil AI setelah user bicara
    };

    recognition.onerror = (event) => {
        document.getElementById('status-text').innerText = "Error Mic: " + event.error;
        stopMic();
    };

    recognition.onend = stopMic;
}

function toggleMic() {
    if (!recognition) return;
    isRecording ? recognition.stop() : recognition.start();
}

function stopMic() {
    isRecording = false;
    document.getElementById('mic-btn').classList.remove('recording');
    document.getElementById('status-text').innerText = "Klik mic untuk berbicara";
}

// --- SPEAKER (Text-to-Speech) ---
function speakJapanese(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); 
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.9; // Diperlambat sedikit untuk kejelasan belajar
    
    const gender = document.getElementById('audio-gender').value;
    utterance.pitch = (gender === "female") ? 1.2 : 0.8;
    
    window.speechSynthesis.speak(utterance);
}

// Ganti dengan API Key Gemini Anda dari https://aistudio.google.com/
const GEMINI_API_KEY = "AQ.Ab8RN6LvR5efa7jd78vCXuU7IbYRww3dkr00tYke5RLgOfuOhg"; 

async function fetchAiResponse(userText) {
    document.getElementById('status-text').innerText = "AI sedang berpikir...";

    try {
        // Panggil Serverless Function milik kita sendiri (bukan langsung ke Google)
        const response = await fetch('/api/gemini', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userText: userText, 
                currentLevel: currentLevel 
            })
        });

        if (!response.ok) {
            throw new Error(`Gagal memuat respons. Status: ${response.status}`);
        }

        // Terima data rapi dari backend
        const result = await response.json();
        
        const aiReply = result.aiReply || "すみません、よく聞き取れませんでした。";
        const options = result.options || [];

        document.getElementById('status-text').innerText = "Klik mic untuk berbicara";
        addChat("AI", aiReply);
        speakJapanese(aiReply);
        updateOptions(options);

    } catch (error) {
        console.error("Kesalahan Jaringan:", error);
        document.getElementById('status-text').innerText = "Gagal terhubung ke server percakapan. Coba lagi.";
    }
}
export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const { userText, currentLevel, currentTopic, history } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY belum dikonfigurasi di Vercel.' });
    }

    const levelPrompts = {
        "Easy": "JLPT N5 / JFT-Basic A1-A2.1 (Gunakan kosakata sangat dasar, kalimat pendek, dan bantu dengan konteks yang jelas).",
        "Normal": "JLPT N4 / JFT-Basic A2.2-A2 (Gunakan tata bahasa dasar-menengah, bentuk ~te, ~tai, ~deshou).",
        "ハード": "JLPT N3 (Gunakan tata bahasa tingkat menengah, percakapan sehari-hari yang alami dan variatif).",
        "Very Hard": "JLPT N2 (Gunakan tata bahasa tingkat lanjut, kosakata abstrak, dan nuansa ungkapan Jepang).",
        "Super Hard": "JLPT N1 (Gunakan keigo, bahasa bisnis/formal, dan ragam ekspresi bernuansa tinggi)."
    };

    const topicPrompts = {
        "TopicA": "Topik A: Kehidupan Sehari-hari & Hobi (Perkenalan, rutinitas, makanan favorit, liburan).",
        "TopicB": "Topik B: Situasi Praktis & Roleplay (Pesan makanan di restoran, belanja di toko, tanya arah, situasi perjalanan)."
    };

    const selectedLevel = levelPrompts[currentLevel] || levelPrompts["Normal"];
    const selectedTopic = topicPrompts[currentTopic] || topicPrompts["TopicA"];

    // System instruction ketat untuk memastikan alur percakapan mengalir
    const systemPrompt = `Anda adalah lawan bicara percakapan bahasa Jepang asli (AI Kaiwa Partner) yang ramah dan interaktif.
Tingkat Kesulitan: ${selectedLevel}
Konteks Pembahasan: ${selectedTopic}

ATURAN UTAMA PERCAKAPAN:
1. Respon pembelajar dalam bahasa Jepang yang alami (1-2 kalimat).
2. WAJIB selalu ajukan 1 pertanyaan lanjutan di akhir respon Anda agar percakapan terus mengalir dan pembelajar tidak mati gaya/nge-blank.
3. Sediakan terjemahan bahasa Indonesia singkat untuk respon Anda agar pembelajar paham maksudnya.
4. Buatkan 3 Opsi Balasan Singkat dalam bahasa Jepang yang bisa dipilih pembelajar untuk menjawab Anda.

Format Output WAJIB JSON persis seperti berikut:
{
  "aiReplyJa": "Teks respon AI dalam bahasa Jepang (beserta pertanyaan lanjutan)",
  "aiReplyId": "Terjemahan respon AI dalam bahasa Indonesia",
  "options": [
    "Opsi balasan 1 (Jawaban positif/singkat)",
    "Opsi balasan 2 (Jawaban detail/alasan)",
    "Opsi balasan 3 (Pertanyaan balik/Opsi opsional)"
  ]
}`;

    // Format histori percakapan agar Gemini mengingat konteks
    let formattedHistory = [];
    if (Array.isArray(history)) {
        formattedHistory = history.map(item => ({
            role: item.sender === 'You' ? 'user' : 'model',
            parts: [{ text: item.text }]
        }));
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    try {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [
                    { role: "user", parts: [{ text: systemPrompt }] },
                    ...formattedHistory,
                    { role: "user", parts: [{ text: userText ? `Pengguna menjawab: "${userText}"` : "Mulai percakapan baru dengan menyapa dan mengajukan pertanyaan pembuka." }] }
                ],
                generationConfig: {
                    responseMimeType: "application/json",
                    temperature: 0.7
                }
            })
        });

        if (!response.ok) {
            throw new Error(`Gemini API Error: ${response.status}`);
        }

        const data = await response.json();
        let rawText = data.candidates[0].content.parts[0].text;
        
        // Membersihkan tag markdown jika ada
        rawText = rawText.replace(/```json|```/g, "").trim();
        const parsedResult = JSON.parse(rawText);

        res.status(200).json(parsedResult);

    } catch (error) {
        console.error("Serverless Function Error:", error);
        res.status(500).json({ 
            error: "Gagal memproses percakapan.",
            aiReplyJa: "すみません、もう一度言っていただけますか？",
            aiReplyId: "(Maaf, bisa tolong ulangi sekali lagi?)",
            options: ["はい、わかりました", "もう一度おねがいします"]
        });
    }
}
